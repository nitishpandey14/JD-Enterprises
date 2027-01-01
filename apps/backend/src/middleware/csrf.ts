import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import type { AppEnv } from '../config/env.js';
import { AppError } from '../middleware/errorHandler.js';

export const ACCESS_COOKIE_NAME = 'jd_access_token';
export const REFRESH_COOKIE_NAME = 'jd_refresh_token';
export const CSRF_COOKIE_NAME = 'jd_csrf_token';

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export function issueCsrfCookie(res: Response, env: AppEnv): string {
  const token = crypto.randomBytes(24).toString('hex');
  res.cookie(CSRF_COOKIE_NAME, token, {
    httpOnly: false,
    sameSite: 'lax',
    secure: env.cookieSecureEffective,
    domain: env.COOKIE_DOMAIN,
    path: '/',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
  return token;
}

/**
 * Enforces Origin check and double-submit CSRF token validation on state-changing
 * requests authenticated via HTTP-only cookies.
 */
export function csrfProtection(env: AppEnv) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!MUTATING_METHODS.has(req.method.toUpperCase())) {
      next();
      return;
    }

    const origin = req.headers.origin;
    if (origin && !env.corsOriginList.includes(origin)) {
      next(new AppError(403, 'CSRF_ORIGIN_DENIED', 'Origin is not permitted for state changes'));
      return;
    }

    const hasAuthCookies = Boolean(
      req.cookies?.[ACCESS_COOKIE_NAME] || req.cookies?.[REFRESH_COOKIE_NAME],
    );
    const hasBearerHeader =
      typeof req.headers.authorization === 'string' &&
      req.headers.authorization.startsWith('Bearer ');

    if (hasAuthCookies && !hasBearerHeader) {
      const cookieCsrf = req.cookies?.[CSRF_COOKIE_NAME];
      const headerCsrf = req.headers['x-csrf-token'];

      if (
        typeof cookieCsrf !== 'string' ||
        typeof headerCsrf !== 'string' ||
        cookieCsrf.length < 16 ||
        cookieCsrf.length !== headerCsrf.length ||
        !crypto.timingSafeEqual(Buffer.from(cookieCsrf), Buffer.from(headerCsrf))
      ) {
        next(new AppError(403, 'CSRF_TOKEN_INVALID', 'Invalid or missing CSRF token'));
        return;
      }
    }

    next();
  };
}
