import type { NextFunction, Request, Response } from 'express';
import type { RoleName } from '@jd/shared';
import type { AppEnv } from '../config/env.js';
import { AppError } from './errorHandler.js';
import { ACCESS_COOKIE_NAME } from './csrf.js';
import { verifyAccessToken } from '../utils/crypto.js';

export interface AuthContext {
  userId: string;
  email: string;
  role: RoleName;
  permissions: string[];
  buyerId: string | null;
  sessionId?: string;
  mfaVerified: boolean;
  mfaEnrollmentRequired: boolean;
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}

function extractBearerOrCookieToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) return token;
  }
  const cookieToken = req.cookies?.[ACCESS_COOKIE_NAME] as string | undefined;
  if (cookieToken && cookieToken.trim()) {
    return cookieToken.trim();
  }
  return null;
}

export function authenticate(env: Pick<AppEnv, 'JWT_ACCESS_SECRET'>) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const token = extractBearerOrCookieToken(req);
    if (!token) {
      next(new AppError(401, 'UNAUTHORIZED', 'Authentication is required'));
      return;
    }

    try {
      const claims = verifyAccessToken(token, env);
      req.auth = {
        userId: claims.sub,
        email: claims.email,
        role: claims.role,
        permissions: claims.permissions,
        buyerId: claims.buyerId ?? null,
        sessionId: claims.sessionId,
        mfaVerified: Boolean(claims.mfaVerified),
        mfaEnrollmentRequired: Boolean(claims.mfaEnrollmentRequired),
      };
      next();
    } catch {
      next(new AppError(401, 'INVALID_TOKEN', 'Authentication token is invalid or expired'));
    }
  };
}

export function optionalAuthenticate(env: Pick<AppEnv, 'JWT_ACCESS_SECRET'>) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const token = extractBearerOrCookieToken(req);
    if (!token) {
      next();
      return;
    }

    try {
      const claims = verifyAccessToken(token, env);
      req.auth = {
        userId: claims.sub,
        email: claims.email,
        role: claims.role,
        permissions: claims.permissions,
        buyerId: claims.buyerId ?? null,
        sessionId: claims.sessionId,
        mfaVerified: Boolean(claims.mfaVerified),
        mfaEnrollmentRequired: Boolean(claims.mfaEnrollmentRequired),
      };
    } catch {
      // Optional auth ignores expired/invalid tokens without elevating privileges
    }
    next();
  };
}
