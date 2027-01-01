import crypto from 'node:crypto';
import type { Response, Request } from 'express';
import {
  PRIVILEGED_ADMIN_ROLES,
  type RoleName,
} from '@jd/shared';
import {
  RoleModel,
  UserModel,
  type RefreshTokenRecord,
  type RoleDocument,
  type UserDocument,
} from '@jd/database';
import type { AppEnv } from '../../config/env.js';
import { AppError } from '../../middleware/errorHandler.js';
import {
  ACCESS_COOKIE_NAME,
  REFRESH_COOKIE_NAME,
  issueCsrfCookie,
} from '../../middleware/csrf.js';
import {
  generateOpaqueToken,
  hashPassword,
  sha256Hex,
  signAccessToken,
  signMfaChallengeToken,
  signRefreshToken,
  verifyMfaChallengeToken,
  verifyPassword,
  verifyRefreshToken,
} from '../../utils/crypto.js';
import {
  buildOtpAuthUri,
  decryptMfaSecret,
  encryptMfaSecret,
  generateQrDataUrl,
  generateRecoveryCodes,
  generateTotpSecret,
  matchRecoveryCode,
  verifyTotpCode,
} from '../../utils/totp.js';
import type { EmailService } from '../../services/email.service.js';
import { recordAuditEvent } from '../../services/audit.service.js';

export interface AuthUserView {
  id: string;
  email: string;
  fullName: string;
  role: RoleName;
  roleDisplayName: string;
  permissions: string[];
  buyerId: string | null;
  status: 'active' | 'invited' | 'suspended';
  mfaEnabled: boolean;
  mfaEnrollmentRequired: boolean;
  lastLoginAt: string | null;
}

const MAX_ACTIVE_SESSIONS_STORED = 20;

function parseRefreshTtlMs(expiresIn: string): number {
  const match = /^(\d+)([smhd])$/.exec(expiresIn.trim());
  if (!match) return 7 * 24 * 60 * 60 * 1000;
  const amount = Number(match[1]);
  const unit = match[2];
  const multipliers: Record<string, number> = {
    s: 1000,
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000,
  };
  return amount * (multipliers[unit!] ?? 24 * 60 * 60 * 1000);
}

function isPrivilegedRole(role: RoleName): boolean {
  return PRIVILEGED_ADMIN_ROLES.includes(role);
}

function toUserView(user: UserDocument, role: RoleDocument): AuthUserView {
  return {
    id: String(user._id),
    email: user.email,
    fullName: user.fullName,
    role: role.name,
    roleDisplayName: role.displayName,
    permissions: role.permissions,
    buyerId: user.buyerId ? String(user.buyerId) : null,
    status: user.status,
    mfaEnabled: user.mfaEnabled,
    mfaEnrollmentRequired: isPrivilegedRole(role.name) && !user.mfaEnabled,
    lastLoginAt: user.lastLoginAt ? user.lastLoginAt.toISOString() : null,
  };
}

export function clearAuthCookies(res: Response, env: AppEnv): void {
  res.clearCookie(ACCESS_COOKIE_NAME, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.cookieSecureEffective,
    domain: env.COOKIE_DOMAIN,
    path: '/api/v1',
  });
  res.clearCookie(REFRESH_COOKIE_NAME, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.cookieSecureEffective,
    domain: env.COOKIE_DOMAIN,
    path: '/api/v1/auth',
  });
}

function setSessionCookies(
  res: Response,
  accessToken: string,
  refreshToken: string,
  env: AppEnv,
): string {
  res.cookie(ACCESS_COOKIE_NAME, accessToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.cookieSecureEffective,
    domain: env.COOKIE_DOMAIN,
    path: '/api/v1',
    maxAge: 30 * 60 * 1000,
  });

  res.cookie(REFRESH_COOKIE_NAME, refreshToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.cookieSecureEffective,
    domain: env.COOKIE_DOMAIN,
    path: '/api/v1/auth',
    maxAge: parseRefreshTtlMs(env.JWT_REFRESH_EXPIRES_IN),
  });

  return issueCsrfCookie(res, env);
}

export class AuthService {
  constructor(
    private readonly env: AppEnv,
    private readonly emailService: EmailService,
  ) {}

  private async issueFullSession(
    user: UserDocument,
    role: RoleDocument,
    req: Request,
    res: Response,
    mfaVerified: boolean,
    existingFamilyId?: string,
  ) {
    const sessionId = crypto.randomUUID();
    const familyId = existingFamilyId ?? crypto.randomUUID();
    const jti = crypto.randomUUID();

    const mfaEnrollmentRequired = isPrivilegedRole(role.name) && !user.mfaEnabled;

    const accessToken = signAccessToken(
      {
        sub: String(user._id),
        email: user.email,
        role: role.name,
        permissions: role.permissions,
        buyerId: user.buyerId ? String(user.buyerId) : null,
        sessionId,
        mfaVerified,
        mfaEnrollmentRequired,
      },
      this.env,
    );

    const refreshToken = signRefreshToken(
      {
        sub: String(user._id),
        sessionId,
        familyId,
        jti,
      },
      this.env,
    );

    const record: RefreshTokenRecord = {
      sessionId,
      familyId,
      tokenHash: sha256Hex(refreshToken),
      expiresAt: new Date(Date.now() + parseRefreshTtlMs(this.env.JWT_REFRESH_EXPIRES_IN)),
      createdAt: new Date(),
      lastUsedAt: new Date(),
      revokedAt: null,
      ipAddress: req.ip ?? null,
      userAgent:
        typeof req.headers['user-agent'] === 'string'
          ? req.headers['user-agent'].slice(0, 300)
          : null,
    };

    // Prune expired entries while keeping recent history for refresh reuse detection
    const now = new Date();
    const retained = user.refreshTokens
      .filter((t) => t.expiresAt > now)
      .slice(-(MAX_ACTIVE_SESSIONS_STORED - 1));
    retained.push(record);
    user.refreshTokens = retained;
    user.failedLoginAttempts = 0;
    user.lockedUntil = null;
    user.lastLoginAt = now;
    await user.save();

    const csrfToken = setSessionCookies(res, accessToken, refreshToken, this.env);

    return {
      user: toUserView(user, role),
      accessToken,
      refreshToken,
      csrfToken,
      mfaRequired: false,
      mfaEnrollmentRequired,
    };
  }

  private async handleFailedAttempt(user: UserDocument, req: Request, reason: string) {
    user.failedLoginAttempts = (user.failedLoginAttempts ?? 0) + 1;
    user.lastFailedLoginAt = new Date();

    const threshold = this.env.MAX_FAILED_LOGIN_ATTEMPTS;
    const lockedNow = user.failedLoginAttempts >= threshold;
    if (lockedNow) {
      user.lockedUntil = new Date(Date.now() + this.env.ACCOUNT_LOCK_MINUTES * 60 * 1000);
    }
    await user.save();

    await recordAuditEvent({
      req,
      actorUserId: String(user._id),
      actorEmail: user.email,
      action: lockedNow ? 'auth.login.locked' : 'auth.login.failed',
      resourceType: 'user',
      resourceId: String(user._id),
      changes: { reason, failedAttempts: user.failedLoginAttempts },
      status: 'failure',
    });

    if (lockedNow) {
      throw new AppError(
        423,
        'ACCOUNT_LOCKED',
        `Account temporarily locked due to repeated failed attempts. Try again in ${this.env.ACCOUNT_LOCK_MINUTES} minutes.`,
      );
    }
  }

  async login(
    input: { email: string; password: string; totpCode?: string },
    req: Request,
    res: Response,
  ) {
    const email = input.email.trim().toLowerCase();
    await recordAuditEvent({
      req,
      actorEmail: email,
      action: 'auth.login.attempt',
      resourceType: 'auth',
      status: 'success',
    });

    const user = await UserModel.findOne({ email }).select(
      '+passwordHash +mfaSecretEncrypted +mfaRecoveryCodeHashes +refreshTokens',
    );

    if (!user) {
      await recordAuditEvent({
        req,
        actorEmail: email,
        action: 'auth.login.failed',
        resourceType: 'auth',
        changes: { reason: 'unknown_email' },
        status: 'failure',
      });
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
    }

    if (user.status !== 'active') {
      await recordAuditEvent({
        req,
        actorUserId: String(user._id),
        actorEmail: user.email,
        action: 'auth.login.failed',
        resourceType: 'user',
        resourceId: String(user._id),
        changes: { reason: `account_${user.status}` },
        status: 'failure',
      });
      throw new AppError(403, 'ACCOUNT_INACTIVE', 'Account is suspended or pending activation');
    }

    if (user.lockedUntil && user.lockedUntil > new Date()) {
      await recordAuditEvent({
        req,
        actorUserId: String(user._id),
        actorEmail: user.email,
        action: 'auth.login.locked',
        resourceType: 'user',
        resourceId: String(user._id),
        status: 'failure',
      });
      throw new AppError(
        423,
        'ACCOUNT_LOCKED',
        'Account is temporarily locked due to failed login attempts',
      );
    }

    const passwordOk = await verifyPassword(input.password, user.passwordHash);
    if (!passwordOk) {
      await this.handleFailedAttempt(user, req, 'invalid_password');
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
    }

    const role = await RoleModel.findById(user.roleId);
    if (!role) {
      throw new AppError(500, 'ROLE_MISSING', 'Assigned user role could not be resolved');
    }

    if (user.mfaEnabled) {
      if (input.totpCode && user.mfaSecretEncrypted) {
        let plainSecret: string;
        try {
          plainSecret = decryptMfaSecret(user.mfaSecretEncrypted, this.env.MFA_ENCRYPTION_KEY);
        } catch (err) {
          req.log?.error(
            {
              userId: String(user._id),
              reason: err instanceof Error ? err.message : 'Unknown decryption error',
            },
            'Failed to decrypt MFA secret during inline login verification',
          );
          throw new AppError(
            500,
            'MFA_DECRYPTION_FAILED',
            'Unable to verify authenticator code due to a server MFA configuration mismatch. Contact your administrator.',
          );
        }
        const totpOk = verifyTotpCode(plainSecret, input.totpCode);
        if (!totpOk) {
          await this.handleFailedAttempt(user, req, 'invalid_inline_totp');
          throw new AppError(401, 'INVALID_MFA_CODE', 'Invalid authenticator verification code');
        }
        const session = await this.issueFullSession(user, role, req, res, true);
        await recordAuditEvent({
          req,
          actorUserId: String(user._id),
          actorEmail: user.email,
          actorRole: role.name,
          action: 'auth.login.success',
          resourceType: 'user',
          resourceId: String(user._id),
          changes: { mfaMethod: 'totp_inline' },
          status: 'success',
        });
        return session;
      }

      const challengeToken = signMfaChallengeToken(
        { sub: String(user._id), email: user.email },
        this.env,
      );
      await recordAuditEvent({
        req,
        actorUserId: String(user._id),
        actorEmail: user.email,
        actorRole: role.name,
        action: 'auth.login.mfa_challenge',
        resourceType: 'user',
        resourceId: String(user._id),
        status: 'success',
      });
      return {
        mfaRequired: true,
        mfaEnrollmentRequired: false,
        challengeToken,
      };
    }

    const session = await this.issueFullSession(user, role, req, res, false);
    await recordAuditEvent({
      req,
      actorUserId: String(user._id),
      actorEmail: user.email,
      actorRole: role.name,
      action: 'auth.login.success',
      resourceType: 'user',
      resourceId: String(user._id),
      changes: { mfaEnrollmentRequired: session.mfaEnrollmentRequired },
      status: 'success',
    });
    return session;
  }

  async verifyMfaChallenge(
    input: { challengeToken: string; code: string },
    req: Request,
    res: Response,
  ) {
    let claims;
    try {
      claims = verifyMfaChallengeToken(input.challengeToken, this.env);
    } catch {
      throw new AppError(401, 'INVALID_MFA_CHALLENGE', 'MFA verification challenge has expired');
    }

    const user = await UserModel.findById(claims.sub).select(
      '+mfaSecretEncrypted +mfaRecoveryCodeHashes +refreshTokens',
    );
    if (!user || user.status !== 'active' || !user.mfaEnabled || !user.mfaSecretEncrypted) {
      throw new AppError(401, 'INVALID_MFA_CHALLENGE', 'Unable to verify MFA challenge');
    }

    if (user.lockedUntil && user.lockedUntil > new Date()) {
      throw new AppError(423, 'ACCOUNT_LOCKED', 'Account is temporarily locked');
    }

    const role = await RoleModel.findById(user.roleId);
    if (!role) {
      throw new AppError(500, 'ROLE_MISSING', 'Assigned user role missing');
    }

    const cleanCode = input.code.trim();

    if (/^\d{6}$/.test(cleanCode)) {
      let plainSecret: string;
      try {
        plainSecret = decryptMfaSecret(user.mfaSecretEncrypted, this.env.MFA_ENCRYPTION_KEY);
      } catch (err) {
        req.log?.error(
          {
            userId: String(user._id),
            reason: err instanceof Error ? err.message : 'Unknown decryption error',
          },
          'Failed to decrypt MFA secret during challenge verification',
        );
        throw new AppError(
          500,
          'MFA_DECRYPTION_FAILED',
          'Unable to verify authenticator code due to a server MFA configuration mismatch. You can still sign in with a recovery code or contact your administrator.',
        );
      }

      if (verifyTotpCode(plainSecret, cleanCode)) {
        const session = await this.issueFullSession(user, role, req, res, true);
        await recordAuditEvent({
          req,
          actorUserId: String(user._id),
          actorEmail: user.email,
          actorRole: role.name,
          action: 'auth.mfa.verified',
          resourceType: 'user',
          resourceId: String(user._id),
          changes: { method: 'totp' },
          status: 'success',
        });
        return session;
      }
    }

    const recoveryIdx = await matchRecoveryCode(cleanCode, user.mfaRecoveryCodeHashes);
    if (recoveryIdx >= 0) {
      user.mfaRecoveryCodeHashes.splice(recoveryIdx, 1);
      const session = await this.issueFullSession(user, role, req, res, true);
      await recordAuditEvent({
        req,
        actorUserId: String(user._id),
        actorEmail: user.email,
        actorRole: role.name,
        action: 'auth.mfa.recovery_used',
        resourceType: 'user',
        resourceId: String(user._id),
        changes: { remainingRecoveryCodes: user.mfaRecoveryCodeHashes.length },
        status: 'success',
      });
      return session;
    }

    await this.handleFailedAttempt(user, req, 'invalid_mfa_code');
    throw new AppError(401, 'INVALID_MFA_CODE', 'Invalid authenticator or recovery code');
  }

  async startMfaSetup(userId: string, req: Request) {
    const user = await UserModel.findById(userId).select('+mfaPendingSecretEncrypted');
    if (!user || user.status !== 'active') {
      throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
    }

    const secret = generateTotpSecret();
    user.mfaPendingSecretEncrypted = encryptMfaSecret(secret, this.env.MFA_ENCRYPTION_KEY);
    await user.save();

    const otpauthUri = buildOtpAuthUri(user.email, secret);
    const qrCodeDataUrl = await generateQrDataUrl(otpauthUri);

    await recordAuditEvent({
      req,
      actorUserId: String(user._id),
      actorEmail: user.email,
      action: 'auth.mfa.setup_started',
      resourceType: 'user',
      resourceId: String(user._id),
      status: 'success',
    });

    return {
      manualEntryKey: secret,
      otpauthUri,
      qrCodeDataUrl,
    };
  }

  async verifyAndEnableMfa(userId: string, code: string, req: Request, res: Response) {
    const user = await UserModel.findById(userId).select(
      '+mfaPendingSecretEncrypted +mfaSecretEncrypted +mfaRecoveryCodeHashes +refreshTokens',
    );
    if (!user || !user.mfaPendingSecretEncrypted) {
      throw new AppError(400, 'MFA_SETUP_NOT_STARTED', 'Initiate MFA setup before verifying');
    }

    let pendingSecret: string;
    try {
      pendingSecret = decryptMfaSecret(
        user.mfaPendingSecretEncrypted,
        this.env.MFA_ENCRYPTION_KEY,
      );
    } catch (err) {
      req.log?.error(
        {
          userId: String(user._id),
          reason: err instanceof Error ? err.message : 'Unknown decryption error',
        },
        'Failed to decrypt pending MFA secret during enrollment verification',
      );
      throw new AppError(
        400,
        'MFA_SETUP_INVALID',
        'Your pending MFA setup could not be verified. Please restart MFA enrollment.',
      );
    }
    if (!verifyTotpCode(pendingSecret, code)) {
      await recordAuditEvent({
        req,
        actorUserId: String(user._id),
        actorEmail: user.email,
        action: 'auth.mfa.setup_failed',
        resourceType: 'user',
        resourceId: String(user._id),
        status: 'failure',
      });
      throw new AppError(400, 'INVALID_MFA_CODE', 'Verification code did not match authenticator app');
    }

    const { plainCodes, hashedCodes } = await generateRecoveryCodes(10);
    user.mfaSecretEncrypted = user.mfaPendingSecretEncrypted;
    user.mfaPendingSecretEncrypted = null;
    user.mfaEnabled = true;
    user.mfaRecoveryCodeHashes = hashedCodes;

    const role = await RoleModel.findById(user.roleId);
    if (!role) {
      throw new AppError(500, 'ROLE_MISSING', 'Assigned user role missing');
    }

    const session = await this.issueFullSession(user, role, req, res, true);

    await recordAuditEvent({
      req,
      actorUserId: String(user._id),
      actorEmail: user.email,
      actorRole: role.name,
      action: 'auth.mfa.enabled',
      resourceType: 'user',
      resourceId: String(user._id),
      status: 'success',
    });

    return {
      ...session,
      recoveryCodes: plainCodes,
    };
  }

  async refreshSession(rawRefreshToken: string | undefined, req: Request, res: Response) {
    if (!rawRefreshToken) {
      throw new AppError(401, 'REFRESH_TOKEN_MISSING', 'Refresh token is required');
    }

    let claims;
    try {
      claims = verifyRefreshToken(rawRefreshToken, this.env);
    } catch {
      clearAuthCookies(res, this.env);
      throw new AppError(401, 'INVALID_REFRESH_TOKEN', 'Refresh token is invalid or expired');
    }

    const user = await UserModel.findById(claims.sub).select('+refreshTokens');
    if (!user || user.status !== 'active') {
      clearAuthCookies(res, this.env);
      throw new AppError(401, 'INVALID_REFRESH_TOKEN', 'Session is no longer valid');
    }

    const incomingHash = sha256Hex(rawRefreshToken);
    const matching = user.refreshTokens.find((item) => item.tokenHash === incomingHash);

    if (!matching) {
      // Unknown token with valid JWT signature: revoke family conservatively
      for (const item of user.refreshTokens) {
        if (item.familyId === claims.familyId && !item.revokedAt) {
          item.revokedAt = new Date();
        }
      }
      await user.save();
      clearAuthCookies(res, this.env);
      await recordAuditEvent({
        req,
        actorUserId: String(user._id),
        actorEmail: user.email,
        action: 'auth.refresh.reuse_detected',
        resourceType: 'session',
        resourceId: claims.familyId,
        changes: { reason: 'unknown_token_in_family' },
        status: 'failure',
      });
      throw new AppError(401, 'TOKEN_REUSE_DETECTED', 'Refresh token reuse detected; session revoked');
    }

    if (matching.revokedAt) {
      // Reuse of a previously rotated or revoked refresh token! Revoke the whole session family immediately.
      for (const item of user.refreshTokens) {
        if (item.familyId === matching.familyId && !item.revokedAt) {
          item.revokedAt = new Date();
        }
      }
      await user.save();
      clearAuthCookies(res, this.env);
      await recordAuditEvent({
        req,
        actorUserId: String(user._id),
        actorEmail: user.email,
        action: 'auth.refresh.reuse_detected',
        resourceType: 'session',
        resourceId: matching.familyId,
        changes: { compromisedSessionId: matching.sessionId },
        status: 'failure',
      });
      throw new AppError(401, 'TOKEN_REUSE_DETECTED', 'Refresh token reuse detected; all family sessions revoked');
    }

    if (matching.expiresAt <= new Date()) {
      matching.revokedAt = new Date();
      await user.save();
      clearAuthCookies(res, this.env);
      throw new AppError(401, 'REFRESH_TOKEN_EXPIRED', 'Refresh token has expired');
    }

    const role = await RoleModel.findById(user.roleId);
    if (!role) {
      throw new AppError(500, 'ROLE_MISSING', 'Assigned user role missing');
    }

    // Rotate: mark used token revoked and issue replacement in same familyId
    matching.revokedAt = new Date();
    const session = await this.issueFullSession(
      user,
      role,
      req,
      res,
      user.mfaEnabled,
      matching.familyId,
    );

    await recordAuditEvent({
      req,
      actorUserId: String(user._id),
      actorEmail: user.email,
      actorRole: role.name,
      action: 'auth.refresh.rotated',
      resourceType: 'session',
      resourceId: matching.familyId,
      status: 'success',
    });

    return session;
  }

  async logout(rawRefreshToken: string | undefined, req: Request, res: Response): Promise<void> {
    if (rawRefreshToken) {
      try {
        const claims = verifyRefreshToken(rawRefreshToken, this.env);
        const user = await UserModel.findById(claims.sub).select('+refreshTokens');
        if (user) {
          const hash = sha256Hex(rawRefreshToken);
          for (const item of user.refreshTokens) {
            if (item.tokenHash === hash || item.sessionId === claims.sessionId) {
              item.revokedAt = new Date();
            }
          }
          await user.save();
          await recordAuditEvent({
            req,
            actorUserId: String(user._id),
            actorEmail: user.email,
            action: 'auth.logout',
            resourceType: 'session',
            resourceId: claims.sessionId,
            status: 'success',
          });
        }
      } catch {
        // Always clear cookies even if refresh token was expired
      }
    } else if (req.auth) {
      await recordAuditEvent({
        req,
        action: 'auth.logout',
        resourceType: 'session',
        resourceId: req.auth.sessionId ?? null,
        status: 'success',
      });
    }

    clearAuthCookies(res, this.env);
  }

  async logoutAll(userId: string, req: Request, res: Response): Promise<void> {
    const user = await UserModel.findById(userId).select('+refreshTokens');
    if (user) {
      const now = new Date();
      for (const item of user.refreshTokens) {
        if (!item.revokedAt) item.revokedAt = now;
      }
      await user.save();
      await recordAuditEvent({
        req,
        actorUserId: String(user._id),
        actorEmail: user.email,
        action: 'auth.logout_all',
        resourceType: 'user',
        resourceId: String(user._id),
        status: 'success',
      });
    }
    clearAuthCookies(res, this.env);
  }

  async getProfile(userId: string) {
    const user = await UserModel.findById(userId).select('+refreshTokens');
    if (!user) {
      throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
    }
    const role = await RoleModel.findById(user.roleId);
    if (!role) {
      throw new AppError(500, 'ROLE_MISSING', 'Assigned user role missing');
    }

    const now = new Date();
    const activeSessions = user.refreshTokens
      .filter((t) => !t.revokedAt && t.expiresAt > now)
      .map((t) => ({
        sessionId: t.sessionId,
        createdAt: t.createdAt,
        lastUsedAt: t.lastUsedAt ?? null,
        expiresAt: t.expiresAt,
        ipAddress: t.ipAddress ?? null,
        userAgent: t.userAgent ?? null,
      }));

    return {
      ...toUserView(user, role),
      activeSessionsCount: activeSessions.length,
      activeSessions,
    };
  }

  async forgotPassword(emailInput: string, req: Request): Promise<void> {
    const email = emailInput.trim().toLowerCase();
    const user = await UserModel.findOne({ email }).select(
      '+passwordResetTokenHash +passwordResetExpiresAt',
    );

    await recordAuditEvent({
      req,
      actorUserId: user ? String(user._id) : null,
      actorEmail: email,
      action: 'auth.password.forgot_requested',
      resourceType: 'auth',
      status: 'success',
    });

    if (!user || user.status !== 'active') {
      return;
    }

    const rawToken = generateOpaqueToken(32);
    user.passwordResetTokenHash = sha256Hex(rawToken);
    user.passwordResetExpiresAt = new Date(Date.now() + 15 * 60 * 1000);
    await user.save();

    const resetBase =
      user.buyerId ? this.env.NEXT_PUBLIC_PORTAL_URL : this.env.NEXT_PUBLIC_ADMIN_URL;
    const resetUrl = `${resetBase.replace(/\/+$/, '')}/reset-password?token=${encodeURIComponent(rawToken)}`;

    await this.emailService.send({
      to: user.email,
      subject: 'JD Enterprises — Password Reset Instructions',
      text: `You requested a password reset for your JD Enterprises account. Use this link within 15 minutes: ${resetUrl}`,
      html: `<p>You requested a password reset for your <strong>JD Enterprises</strong> account.</p><p><a href="${resetUrl}">Reset Password</a> (valid for 15 minutes).</p>`,
    });
  }

  async resetPassword(rawToken: string, newPassword: string, req: Request): Promise<void> {
    const tokenHash = sha256Hex(rawToken.trim());
    const user = await UserModel.findOne({
      passwordResetTokenHash: tokenHash,
    }).select('+passwordHash +passwordResetTokenHash +refreshTokens');

    if (!user || !user.passwordResetExpiresAt || user.passwordResetExpiresAt <= new Date()) {
      await recordAuditEvent({
        req,
        action: 'auth.password.reset',
        resourceType: 'auth',
        changes: { reason: 'invalid_or_expired_token' },
        status: 'failure',
      });
      throw new AppError(400, 'INVALID_RESET_TOKEN', 'Password reset token is invalid or expired');
    }

    user.passwordHash = await hashPassword(newPassword);
    user.passwordResetTokenHash = null;
    user.passwordResetExpiresAt = null;
    user.passwordChangedAt = new Date();
    user.failedLoginAttempts = 0;
    user.lockedUntil = null;
    const now = new Date();
    for (const s of user.refreshTokens) {
      if (!s.revokedAt) s.revokedAt = now;
    }
    await user.save();

    await recordAuditEvent({
      req,
      actorUserId: String(user._id),
      actorEmail: user.email,
      action: 'auth.password.reset',
      resourceType: 'user',
      resourceId: String(user._id),
      status: 'success',
    });
  }

  async changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string,
    req: Request,
    res: Response,
  ): Promise<void> {
    const user = await UserModel.findById(userId).select('+passwordHash +refreshTokens');
    if (!user) {
      throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
    }

    const ok = await verifyPassword(currentPassword, user.passwordHash);
    if (!ok) {
      await recordAuditEvent({
        req,
        actorUserId: String(user._id),
        actorEmail: user.email,
        action: 'auth.password.change_failed',
        resourceType: 'user',
        resourceId: String(user._id),
        status: 'failure',
      });
      throw new AppError(401, 'INVALID_PASSWORD', 'Current password is incorrect');
    }

    user.passwordHash = await hashPassword(newPassword);
    user.passwordChangedAt = new Date();
    const now = new Date();
    for (const s of user.refreshTokens) {
      if (!s.revokedAt) s.revokedAt = now;
    }
    await user.save();

    clearAuthCookies(res, this.env);

    await recordAuditEvent({
      req,
      actorUserId: String(user._id),
      actorEmail: user.email,
      action: 'auth.password.changed',
      resourceType: 'user',
      resourceId: String(user._id),
      status: 'success',
    });
  }
}
