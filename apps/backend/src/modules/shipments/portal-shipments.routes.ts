import { Router } from 'express';
import { z } from 'zod';
import { documentQuerySchema, objectIdSchema, shipmentQuerySchema } from '@jd/validators';
import type { AppEnv } from '../../config/env.js';
import { authenticate } from '../../middleware/auth.js';
import { requireBuyerScope } from '../../middleware/authorize.js';
import { validateRequest } from '../../middleware/validate.js';
import type { EmailService } from '../../services/email.service.js';
import { createStorageService } from '../../services/storage.service.js';
import { ShipmentService } from './shipment.service.js';

const idParamSchema = z.object({ id: objectIdSchema });

export function createPortalShipmentsRouter(
  env: AppEnv,
  emailService: EmailService,
): Router {
  const router = Router();
  const storage = createStorageService(env);
  const service = new ShipmentService(env, emailService, storage);

  router.use(authenticate(env));
  router.use(requireBuyerScope());

  router.get(
    '/shipments',
    validateRequest({ query: shipmentQuerySchema }),
    async (req, res, next) => {
      try {
        const query = req.query as unknown as z.infer<typeof shipmentQuerySchema>;
        const result = await service.listShipments(query, {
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
    '/shipments/:id',
    validateRequest({ params: idParamSchema }),
    async (req, res, next) => {
      try {
        const shipment = await service.getShipmentById(
          String(req.params.id),
          req.auth!.buyerId!,
        );
        res.status(200).json({
          success: true,
          data: shipment,
          meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/documents',
    validateRequest({ query: documentQuerySchema }),
    async (req, res, next) => {
      try {
        const query = req.query as unknown as z.infer<typeof documentQuerySchema>;
        const result = await service.listDocuments(query, {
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
    '/documents/:id/download',
    validateRequest({ params: idParamSchema }),
    async (req, res, next) => {
      try {
        const fileObj = await service.downloadPrivateDocument(
          String(req.params.id),
          req.auth!.buyerId!,
        );
        const safeFilename = fileObj.filename.replace(/[^a-zA-Z0-9._-]+/g, '_');
        res.setHeader('Content-Type', fileObj.mimeType);
        res.setHeader('Content-Disposition', `attachment; filename="${safeFilename}"`);
        res.setHeader('Cache-Control', 'private, no-store');
        res.status(200).send(fileObj.buffer);
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
