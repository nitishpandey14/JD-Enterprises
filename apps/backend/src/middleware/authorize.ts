import type { NextFunction, Request, Response } from 'express';
import { PERMISSIONS, PRIVILEGED_ADMIN_ROLES, type RoleName } from '@jd/shared';
import { AppError } from './errorHandler.js';

export function hasPermission(granted: readonly string[], required: string): boolean {
  if (granted.includes(PERMISSIONS.ALL)) {
    return true;
  }
  return granted.includes(required);
}

/**
 * Blocks privileged admin accounts from invoking Admin APIs until TOTP MFA
 * enrollment is completed (`mfaEnrollmentRequired === false`).
 */
export function requireMfaComplete() {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.auth) {
      next(new AppError(401, 'UNAUTHORIZED', 'Authentication is required'));
      return;
    }
    if (req.auth.role === 'buyer') {
      next(new AppError(403, 'FORBIDDEN', 'Staff authorization required'));
      return;
    }
    if (req.auth.mfaEnrollmentRequired) {
      next(
        new AppError(
          403,
          'MFA_ENROLLMENT_REQUIRED',
          'Privileged accounts must complete TOTP MFA setup before accessing admin resources',
        ),
      );
      return;
    }
    if (PRIVILEGED_ADMIN_ROLES.includes(req.auth.role) && !req.auth.mfaVerified) {
      next(
        new AppError(
          403,
          'MFA_VERIFICATION_REQUIRED',
          'MFA verification is required for this privileged session',
        ),
      );
      return;
    }
    next();
  };
}

export function requirePermissions(...requiredPermissions: string[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.auth) {
      next(new AppError(401, 'UNAUTHORIZED', 'Authentication is required'));
      return;
    }

    const ok = requiredPermissions.every((perm) => hasPermission(req.auth!.permissions, perm));
    if (!ok) {
      next(
        new AppError(403, 'FORBIDDEN', 'You do not have permission to perform this action'),
      );
      return;
    }

    next();
  };
}

export function requireAnyPermission(...allowedPermissions: string[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.auth) {
      next(new AppError(401, 'UNAUTHORIZED', 'Authentication is required'));
      return;
    }

    const ok = allowedPermissions.some((perm) => hasPermission(req.auth!.permissions, perm));
    if (!ok) {
      next(
        new AppError(403, 'FORBIDDEN', 'You do not have permission to perform this action'),
      );
      return;
    }

    next();
  };
}

export function requireRoles(...allowedRoles: RoleName[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.auth) {
      next(new AppError(401, 'UNAUTHORIZED', 'Authentication is required'));
      return;
    }
    if (!allowedRoles.includes(req.auth.role)) {
      next(new AppError(403, 'FORBIDDEN', 'Role is not authorized for this resource'));
      return;
    }
    next();
  };
}

/**
 * Enforces strict tenant isolation for Buyer Portal routes:
 * Buyer identity is derived strictly from verified JWT claims (`req.auth.buyerId`).
 */
export function requireBuyerScope() {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.auth) {
      next(new AppError(401, 'UNAUTHORIZED', 'Authentication is required'));
      return;
    }
    if (req.auth.role !== 'buyer' || !req.auth.buyerId) {
      next(new AppError(403, 'FORBIDDEN', 'Active buyer portal profile is required'));
      return;
    }
    next();
  };
}
