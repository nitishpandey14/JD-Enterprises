import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  mfaChallengeVerifySchema,
  mfaSetupVerifySchema,
  resetPasswordSchema,
} from '@jd/validators';
import type { AppEnv } from '../../config/env.js';
import { authenticate } from '../../middleware/auth.js';
import { REFRESH_COOKIE_NAME, issueCsrfCookie } from '../../middleware/csrf.js';
import { validateRequest } from '../../middleware/validate.js';
import type { EmailService } from '../../services/email.service.js';
import { AuthService } from './auth.service.js';

export function createAuthRouter(env: AppEnv, emailService: EmailService): Router {
  const router = Router();
  const authService = new AuthService(env, emailService);

  const authRateLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: env.NODE_ENV === 'test' ? 500 : 25,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      error: {
        code: 'AUTH_RATE_LIMITED',
        message: 'Too many authentication attempts. Please wait and try again.',
      },
    },
  });

  router.get('/csrf', (req, res) => {
    const csrfToken = issueCsrfCookie(res, env);
    res.status(200).json({
      success: true,
      data: { csrfToken },
      meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
    });
  });

  router.post(
    '/login',
    authRateLimiter,
    validateRequest({ body: loginSchema }),
    async (req, res, next) => {
      try {
        const result = await authService.login(req.body, req, res);
        res.status(200).json({
          success: true,
          data: result,
          meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/mfa/verify',
    authRateLimiter,
    validateRequest({ body: mfaChallengeVerifySchema }),
    async (req, res, next) => {
      try {
        const result = await authService.verifyMfaChallenge(req.body, req, res);
        res.status(200).json({
          success: true,
          data: result,
          meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post('/mfa/setup', authenticate(env), async (req, res, next) => {
    try {
      const result = await authService.startMfaSetup(req.auth!.userId, req);
      res.status(200).json({
        success: true,
        data: result,
        meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
      });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/mfa/verify-setup',
    authenticate(env),
    validateRequest({ body: mfaSetupVerifySchema }),
    async (req, res, next) => {
      try {
        const result = await authService.verifyAndEnableMfa(
          req.auth!.userId,
          req.body.code,
          req,
          res,
        );
        res.status(200).json({
          success: true,
          data: result,
          meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post('/refresh', async (req, res, next) => {
    try {
      const cookieToken = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
      const bodyToken =
        typeof req.body?.refreshToken === 'string' ? req.body.refreshToken : undefined;
      const result = await authService.refreshSession(cookieToken ?? bodyToken, req, res);
      res.status(200).json({
        success: true,
        data: result,
        meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/logout', async (req, res, next) => {
    try {
      const cookieToken = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
      await authService.logout(cookieToken, req, res);
      res.status(200).json({
        success: true,
        data: { loggedOut: true },
        meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/logout-all', authenticate(env), async (req, res, next) => {
    try {
      await authService.logoutAll(req.auth!.userId, req, res);
      res.status(200).json({
        success: true,
        data: { loggedOutAll: true },
        meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/me', authenticate(env), async (req, res, next) => {
    try {
      const profile = await authService.getProfile(req.auth!.userId);
      res.status(200).json({
        success: true,
        data: profile,
        meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
      });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/forgot-password',
    authRateLimiter,
    validateRequest({ body: forgotPasswordSchema }),
    async (req, res, next) => {
      try {
        await authService.forgotPassword(req.body.email, req);
        res.status(200).json({
          success: true,
          data: {
            message: 'If an active account exists for that email, password reset instructions have been sent.',
          },
          meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/reset-password',
    authRateLimiter,
    validateRequest({ body: resetPasswordSchema }),
    async (req, res, next) => {
      try {
        await authService.resetPassword(req.body.token, req.body.newPassword, req);
        res.status(200).json({
          success: true,
          data: { reset: true },
          meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/change-password',
    authenticate(env),
    validateRequest({ body: changePasswordSchema }),
    async (req, res, next) => {
      try {
        await authService.changePassword(
          req.auth!.userId,
          req.body.currentPassword,
          req.body.newPassword,
          req,
          res,
        );
        res.status(200).json({
          success: true,
          data: { changed: true },
          meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
