import { Router } from 'express';
import { z } from 'zod';
import { objectIdSchema, orderQuerySchema } from '@jd/validators';
import type { AppEnv } from '../../config/env.js';
import { authenticate } from '../../middleware/auth.js';
import { requireBuyerScope } from '../../middleware/authorize.js';
import { validateRequest } from '../../middleware/validate.js';
import type { EmailService } from '../../services/email.service.js';
import { createStorageService } from '../../services/storage.service.js';
import { OrderService } from './order.service.js';

const idParamSchema = z.object({ id: objectIdSchema });
const orderDocParamsSchema = z.object({
  id: objectIdSchema,
  docId: objectIdSchema,
});

export function createPortalOrdersRouter(
  env: AppEnv,
  emailService: EmailService,
): Router {
  const router = Router();
  const storage = createStorageService(env);
  const service = new OrderService(env, emailService, storage);

  router.use(authenticate(env));
  router.use(requireBuyerScope());

  router.get(
    '/orders',
    validateRequest({ query: orderQuerySchema }),
    async (req, res, next) => {
      try {
        const query = req.query as unknown as z.infer<typeof orderQuerySchema>;
        const result = await service.listOrders(query, {
          buyerScopeId: req.auth!.buyerId!,
        });
        res.status(200).json({
          success: true,
          data: result.items,
          meta: {
            page: result.page,
            limit: result.limit,
            total: result.total,
            totalPages: result.totalPages,
            requestId: typeof req.id === 'string' ? req.id : undefined,
          },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/orders/:id',
    validateRequest({ params: idParamSchema }),
    async (req, res, next) => {
      try {
        const order = await service.getOrderById(
          String(req.params.id),
          req.auth!.buyerId!,
        );
        res.status(200).json({
          success: true,
          data: order,
          meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/orders/:id/pdf',
    validateRequest({ params: idParamSchema }),
    async (req, res, next) => {
      try {
        const result = await service.getPdfDownloadForOrder(String(req.params.id), {
          buyerScopeId: req.auth!.buyerId!,
          actor: {
            userId: req.auth!.userId,
            email: req.auth!.email,
            fullName: req.auth!.email,
          },
        });
        const safeFilename = result.filename.replace(/[^a-zA-Z0-9._-]+/g, '_');
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename="${safeFilename}"`);
        res.setHeader('Cache-Control', 'private, no-store');
        res.status(200).send(result.buffer);
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/orders/:id/documents/:docId/download',
    validateRequest({ params: orderDocParamsSchema }),
    async (req, res, next) => {
      try {
        const result = await service.downloadOrderDocument(
          String(req.params.id),
          String(req.params.docId),
          req.auth!.buyerId!,
        );
        const safeFilename = result.filename.replace(/[^a-zA-Z0-9._-]+/g, '_');
        res.setHeader('Content-Type', result.mimeType);
        res.setHeader('Content-Disposition', `attachment; filename="${safeFilename}"`);
        res.setHeader('Cache-Control', 'private, no-store');
        res.status(200).send(result.buffer);
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
