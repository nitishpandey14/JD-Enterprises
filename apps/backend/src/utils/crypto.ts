import crypto from 'node:crypto';
import jwt, { type SignOptions } from 'jsonwebtoken';
import type { RoleName } from '@jd/shared';
import { hashPassword, sha256Hex, verifyPassword } from '@jd/database';
import type { AppEnv } from '../config/env.js';

export { hashPassword, verifyPassword, sha256Hex };

export interface AccessTokenClaims {
  sub: string;
  email: string;
  role: RoleName;
  permissions: string[];
  buyerId?: string | null;
  sessionId?: string;
  mfaVerified?: boolean;
  mfaEnrollmentRequired?: boolean;
  type: 'access';
}

export interface RefreshTokenClaims {
  sub: string;
  sessionId: string;
  familyId: string;
  jti: string;
  type: 'refresh';
}

export interface MfaChallengeClaims {
  sub: string;
  email: string;
  type: 'mfa_challenge';
}

export function generateOpaqueToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString('base64url');
}

export function signAccessToken(
  claims: Omit<AccessTokenClaims, 'type'>,
  env: Pick<AppEnv, 'JWT_ACCESS_SECRET' | 'JWT_ACCESS_EXPIRES_IN'>,
): string {
  const payload: AccessTokenClaims = { ...claims, type: 'access' };
  return jwt.sign(payload, env.JWT_ACCESS_SECRET, {
    expiresIn: env.JWT_ACCESS_EXPIRES_IN as SignOptions['expiresIn'],
  });
}

export function verifyAccessToken(
  token: string,
  env: Pick<AppEnv, 'JWT_ACCESS_SECRET'>,
): AccessTokenClaims {
  const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET) as AccessTokenClaims;
  if (!decoded || decoded.type !== 'access' || !decoded.sub) {
    throw new Error('Invalid access token claims');
  }
  return decoded;
}

export function signRefreshToken(
  claims: Omit<RefreshTokenClaims, 'type'>,
  env: Pick<AppEnv, 'JWT_REFRESH_SECRET' | 'JWT_REFRESH_EXPIRES_IN'>,
): string {
  const payload: RefreshTokenClaims = { ...claims, type: 'refresh' };
  return jwt.sign(payload, env.JWT_REFRESH_SECRET, {
    expiresIn: env.JWT_REFRESH_EXPIRES_IN as SignOptions['expiresIn'],
  });
}

export function verifyRefreshToken(
  token: string,
  env: Pick<AppEnv, 'JWT_REFRESH_SECRET'>,
): RefreshTokenClaims {
  const decoded = jwt.verify(token, env.JWT_REFRESH_SECRET) as RefreshTokenClaims;
  if (!decoded || decoded.type !== 'refresh' || !decoded.sub || !decoded.familyId || !decoded.jti) {
    throw new Error('Invalid refresh token claims');
  }
  return decoded;
}

export function signMfaChallengeToken(
  claims: Omit<MfaChallengeClaims, 'type'>,
  env: Pick<AppEnv, 'JWT_ACCESS_SECRET'>,
): string {
  return jwt.sign({ ...claims, type: 'mfa_challenge' }, env.JWT_ACCESS_SECRET, {
    expiresIn: '5m',
  });
}

export function verifyMfaChallengeToken(
  token: string,
  env: Pick<AppEnv, 'JWT_ACCESS_SECRET'>,
): MfaChallengeClaims {
  const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET) as MfaChallengeClaims;
  if (!decoded || decoded.type !== 'mfa_challenge' || !decoded.sub) {
    throw new Error('Invalid MFA challenge token');
  }
  return decoded;
}
