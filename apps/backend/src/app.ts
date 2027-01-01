import express, { type Express } from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import { pinoHttp } from 'pino-http';
import crypto from 'node:crypto';
import { loadEnv, type AppEnv } from './config/env.js';
import { createLogger } from './config/logger.js';
import { csrfProtection } from './middleware/csrf.js';
import { sanitizeRequestInputs } from './middleware/sanitize.js';
import { AppError, errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { createEmailService, type EmailService } from './services/email.service.js';
import { createHealthRouter } from './modules/health/health.routes.js';
import { createAuthRouter } from './modules/auth/auth.routes.js';
import { createAdminUsersRouter } from './modules/admin-users/admin-users.routes.js';
import { createAuditLogsRouter } from './modules/audit-logs/audit-logs.routes.js';
import { createAdminMediaRouter } from './modules/admin-media/admin-media.routes.js';
import { createAdminProductsRouter } from './modules/admin-products/admin-products.routes.js';
import { createAdminCmsRouter } from './modules/admin-cms/admin-cms.routes.js';
import { createPublicCmsRouter } from './modules/public-cms/public-cms.routes.js';
import { createPublicEnquiriesRouter } from './modules/crm/public-enquiries.routes.js';
import { createAdminCrmRouter } from './modules/crm/crm.routes.js';
import { createPortalCrmRouter } from './modules/crm/portal-crm.routes.js';
import { createAdminRfqQuotationRouter } from './modules/rfq-quotation/admin-rfq-quotation.routes.js';
import { createPortalRfqQuotationRouter } from './modules/rfq-quotation/portal-rfq-quotation.routes.js';
import { createAdminOrdersRouter } from './modules/orders/admin-orders.routes.js';
import { createPortalOrdersRouter } from './modules/orders/portal-orders.routes.js';
import { createAdminProcurementRouter } from './modules/procurement/admin-procurement.routes.js';
import { createAdminShipmentsRouter } from './modules/shipments/admin-shipments.routes.js';
import { createPortalShipmentsRouter } from './modules/shipments/portal-shipments.routes.js';

export interface CreateAppOptions {
  emailService?: EmailService;
}

export function createApp(env: AppEnv = loadEnv(), options: CreateAppOptions = {}): Express {
  const app = express();
  const logger = createLogger(env);
  const emailService = options.emailService ?? createEmailService(env);

  app.set('trust proxy', env.TRUST_PROXY);
  app.disable('x-powered-by');

  app.use(
    pinoHttp({
      logger,
      genReqId: (req) =>
        (req.headers['x-request-id'] as string | undefined) ?? crypto.randomUUID(),
    }),
  );

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || env.corsOriginList.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(new AppError(403, 'CORS_FORBIDDEN', `Origin ${origin} is not permitted by CORS`));
      },
      credentials: true,
    }),
  );

  app.use(
    rateLimit({
      windowMs: 60 * 1000,
      max: env.NODE_ENV === 'test' ? 1000 : 180,
      standardHeaders: true,
      legacyHeaders: false,
      message: {
        success: false,
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          message: 'Too many requests, please try again shortly',
        },
      },
    }),
  );

  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));
  app.use(cookieParser());
  app.use(sanitizeRequestInputs);
  app.use(csrfProtection(env));

  // Versioned /api/v1 router
  app.use('/api/v1', createHealthRouter(env));
  app.use('/api/v1/public', createPublicCmsRouter(env));
  app.use('/api/v1/public', createPublicEnquiriesRouter(env, emailService));
  app.use('/api/v1/auth', createAuthRouter(env, emailService));
  app.use('/api/v1/admin', createAdminUsersRouter(env));
  app.use('/api/v1/admin', createAuditLogsRouter(env));
  app.use('/api/v1/admin/media', createAdminMediaRouter(env));
  app.use('/api/v1/admin', createAdminProductsRouter(env));
  app.use('/api/v1/admin/cms', createAdminCmsRouter(env));
  app.use('/api/v1/admin/crm', createAdminCrmRouter(env, emailService));
  app.use('/api/v1/admin', createAdminRfqQuotationRouter(env, emailService));
  app.use('/api/v1/admin', createAdminOrdersRouter(env, emailService));
  app.use('/api/v1/admin', createAdminProcurementRouter(env));
  app.use('/api/v1/admin', createAdminShipmentsRouter(env, emailService));
  app.use('/api/v1/portal', createPortalShipmentsRouter(env, emailService));
  app.use('/api/v1/portal', createPortalCrmRouter(env));
  app.use('/api/v1/portal', createPortalRfqQuotationRouter(env, emailService));
  app.use('/api/v1/portal', createPortalOrdersRouter(env, emailService));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
