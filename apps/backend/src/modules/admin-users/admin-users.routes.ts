import { Router } from 'express';
import { PERMISSIONS } from '@jd/shared';
import { RoleModel, UserModel } from '@jd/database';
import {
  createStaffUserSchema,
  updateRolePermissionsSchema,
  updateUserRoleSchema,
  updateUserStatusSchema,
  userIdParamSchema,
} from '@jd/validators';
import type { AppEnv } from '../../config/env.js';
import { authenticate } from '../../middleware/auth.js';
import { requireMfaComplete, requirePermissions } from '../../middleware/authorize.js';
import { AppError } from '../../middleware/errorHandler.js';
import { validateRequest } from '../../middleware/validate.js';
import { hashPassword } from '../../utils/crypto.js';
import { recordAuditEvent } from '../../services/audit.service.js';

export function createAdminUsersRouter(env: AppEnv): Router {
  const router = Router();

  router.use(authenticate(env));
  router.use(requireMfaComplete());

  router.get(
    '/users',
    requirePermissions(PERMISSIONS.USERS_READ),
    async (req, res, next) => {
      try {
        const users = await UserModel.find({ buyerId: null })
          .populate('roleId', 'name displayName permissions')
          .sort({ createdAt: -1 });

        const list = users.map((u) => {
          const roleObj = u.roleId as unknown as {
            _id: unknown;
            name: string;
            displayName: string;
          } | null;
          return {
            id: String(u._id),
            email: u.email,
            fullName: u.fullName,
            status: u.status,
            mfaEnabled: u.mfaEnabled,
            failedLoginAttempts: u.failedLoginAttempts,
            lockedUntil: u.lockedUntil,
            lastLoginAt: u.lastLoginAt,
            role: roleObj
              ? { id: String(roleObj._id), name: roleObj.name, displayName: roleObj.displayName }
              : null,
          };
        });

        res.status(200).json({
          success: true,
          data: list,
          meta: {
            page: 1,
            limit: list.length || 20,
            total: list.length,
            totalPages: 1,
            requestId: typeof req.id === 'string' ? req.id : undefined,
          },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/users',
    requirePermissions(PERMISSIONS.USERS_MANAGE),
    validateRequest({ body: createStaffUserSchema }),
    async (req, res, next) => {
      try {
        const role = await RoleModel.findOne({ name: req.body.roleName });
        if (!role) {
          throw new AppError(400, 'INVALID_ROLE', 'Selected role does not exist');
        }

        const existing = await UserModel.findOne({ email: req.body.email.toLowerCase() });
        if (existing) {
          throw new AppError(409, 'DUPLICATE_EMAIL', 'A user with this email already exists');
        }

        const passwordHash = await hashPassword(req.body.password);
        const created = await UserModel.create({
          email: req.body.email.toLowerCase(),
          fullName: req.body.fullName,
          passwordHash,
          roleId: role._id,
          status: 'active',
          mfaEnabled: false,
          failedLoginAttempts: 0,
          refreshTokens: [],
        });

        await recordAuditEvent({
          req,
          action: 'admin.user.created',
          resourceType: 'user',
          resourceId: String(created._id),
          changes: { email: created.email, roleName: role.name },
          status: 'success',
        });

        res.status(201).json({
          success: true,
          data: {
            id: String(created._id),
            email: created.email,
            fullName: created.fullName,
            status: created.status,
            mfaEnabled: created.mfaEnabled,
            role: { id: String(role._id), name: role.name, displayName: role.displayName },
          },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch(
    '/users/:id/status',
    requirePermissions(PERMISSIONS.USERS_MANAGE),
    validateRequest({ params: userIdParamSchema, body: updateUserStatusSchema }),
    async (req, res, next) => {
      try {
        if (req.params.id === req.auth!.userId && req.body.status === 'suspended') {
          throw new AppError(400, 'SELF_SUSPENSION_DENIED', 'You cannot deactivate your own active account');
        }

        const user = await UserModel.findById(req.params.id).select('+refreshTokens');
        if (!user) {
          throw new AppError(404, 'USER_NOT_FOUND', 'Staff account not found');
        }

        const prevStatus = user.status;
        user.status = req.body.status;
        if (req.body.status === 'suspended') {
          const now = new Date();
          for (const s of user.refreshTokens) {
            if (!s.revokedAt) s.revokedAt = now;
          }
        }
        await user.save();

        await recordAuditEvent({
          req,
          action: 'admin.user.status_changed',
          resourceType: 'user',
          resourceId: String(user._id),
          changes: { from: prevStatus, to: user.status },
          status: 'success',
        });

        res.status(200).json({
          success: true,
          data: { id: String(user._id), status: user.status },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch(
    '/users/:id/role',
    requirePermissions(PERMISSIONS.ROLES_MANAGE),
    validateRequest({ params: userIdParamSchema, body: updateUserRoleSchema }),
    async (req, res, next) => {
      try {
        const role = await RoleModel.findOne({ name: req.body.roleName });
        if (!role) {
          throw new AppError(400, 'INVALID_ROLE', 'Target role not found');
        }

        const user = await UserModel.findById(req.params.id).select('+refreshTokens');
        if (!user) {
          throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
        }

        const prevRoleId = String(user.roleId);
        user.roleId = role._id;
        // Force fresh auth token on role change
        const now = new Date();
        for (const s of user.refreshTokens) {
          if (!s.revokedAt) s.revokedAt = now;
        }
        await user.save();

        await recordAuditEvent({
          req,
          action: 'admin.user.role_changed',
          resourceType: 'user',
          resourceId: String(user._id),
          changes: { prevRoleId, newRole: role.name },
          status: 'success',
        });

        res.status(200).json({
          success: true,
          data: {
            id: String(user._id),
            role: { id: String(role._id), name: role.name, displayName: role.displayName },
          },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/users/:id/sessions',
    requirePermissions(PERMISSIONS.SESSIONS_REVOKE),
    validateRequest({ params: userIdParamSchema }),
    async (req, res, next) => {
      try {
        const user = await UserModel.findById(req.params.id).select('+refreshTokens');
        if (!user) {
          throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
        }

        const now = new Date();
        const active = user.refreshTokens
          .filter((t) => !t.revokedAt && t.expiresAt > now)
          .map((t) => ({
            sessionId: t.sessionId,
            createdAt: t.createdAt,
            lastUsedAt: t.lastUsedAt ?? null,
            expiresAt: t.expiresAt,
            ipAddress: t.ipAddress ?? null,
            userAgent: t.userAgent ?? null,
          }));

        res.status(200).json({
          success: true,
          data: active,
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.delete(
    '/users/:id/sessions',
    requirePermissions(PERMISSIONS.SESSIONS_REVOKE),
    validateRequest({ params: userIdParamSchema }),
    async (req, res, next) => {
      try {
        const user = await UserModel.findById(req.params.id).select('+refreshTokens');
        if (!user) {
          throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
        }

        const now = new Date();
        let revokedCount = 0;
        for (const t of user.refreshTokens) {
          if (!t.revokedAt) {
            t.revokedAt = now;
            revokedCount += 1;
          }
        }
        await user.save();

        await recordAuditEvent({
          req,
          action: 'admin.sessions.revoked',
          resourceType: 'user',
          resourceId: String(user._id),
          changes: { revokedCount },
          status: 'success',
        });

        res.status(200).json({
          success: true,
          data: { revokedCount },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/users/:id/mfa/reset',
    requirePermissions(PERMISSIONS.USERS_MANAGE),
    validateRequest({ params: userIdParamSchema }),
    async (req, res, next) => {
      try {
        if (!req.auth!.mfaVerified) {
          throw new AppError(403, 'MFA_STEP_UP_REQUIRED', 'MFA-verified session required to reset another user MFA');
        }

        const user = await UserModel.findById(req.params.id).select(
          '+mfaSecretEncrypted +mfaPendingSecretEncrypted +mfaRecoveryCodeHashes +refreshTokens',
        );
        if (!user) {
          throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
        }

        user.mfaEnabled = false;
        user.mfaSecretEncrypted = null;
        user.mfaPendingSecretEncrypted = null;
        user.mfaRecoveryCodeHashes = [];
        const now = new Date();
        for (const s of user.refreshTokens) {
          if (!s.revokedAt) s.revokedAt = now;
        }
        await user.save();

        await recordAuditEvent({
          req,
          action: 'admin.user.mfa_reset',
          resourceType: 'user',
          resourceId: String(user._id),
          changes: { targetEmail: user.email },
          status: 'success',
        });

        res.status(200).json({
          success: true,
          data: { id: String(user._id), mfaEnabled: false },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/roles',
    requirePermissions(PERMISSIONS.USERS_READ),
    async (_req, res, next) => {
      try {
        const roles = await RoleModel.find().sort({ name: 1 });
        res.status(200).json({
          success: true,
          data: roles.map((r) => ({
            id: String(r._id),
            name: r.name,
            displayName: r.displayName,
            description: r.description,
            permissions: r.permissions,
            isSystem: r.isSystem,
          })),
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch(
    '/roles/:id',
    requirePermissions(PERMISSIONS.ROLES_MANAGE),
    validateRequest({ params: userIdParamSchema, body: updateRolePermissionsSchema }),
    async (req, res, next) => {
      try {
        const role = await RoleModel.findById(req.params.id);
        if (!role) {
          throw new AppError(404, 'ROLE_NOT_FOUND', 'Role not found');
        }
        if (role.name === 'super_admin') {
          throw new AppError(400, 'SYSTEM_ROLE_LOCKED', 'Super Admin wildcard permissions cannot be downgraded');
        }
        const prevPerms = [...role.permissions];
        role.permissions = req.body.permissions;
        await role.save();

        await recordAuditEvent({
          req,
          action: 'admin.role.updated',
          resourceType: 'role',
          resourceId: String(role._id),
          changes: { roleName: role.name, prevPerms, nextPerms: role.permissions },
          status: 'success',
        });

        res.status(200).json({
          success: true,
          data: {
            id: String(role._id),
            name: role.name,
            displayName: role.displayName,
            permissions: role.permissions,
          },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
