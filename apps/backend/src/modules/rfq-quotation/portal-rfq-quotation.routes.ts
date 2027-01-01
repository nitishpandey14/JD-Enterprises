import { Router } from 'express';
import { z } from 'zod';
import {
  DocumentModel,
  NotificationModel,
  ProductModel,
  UserModel,
} from '@jd/database';
import {
  buyerQuotationResponseSchema,
  objectIdSchema,
  quotationQuerySchema,
  rfqCreateSchema,
  rfqQuerySchema,
} from '@jd/validators';
import type { AppEnv } from '../../config/env.js';
import { authenticate } from '../../middleware/auth.js';
import { requireBuyerScope } from '../../middleware/authorize.js';
import { AppError } from '../../middleware/errorHandler.js';
import { uploadSingleDocument } from '../../middleware/upload.js';
import { validateRequest } from '../../middleware/validate.js';
import { recordAuditEvent } from '../../services/audit.service.js';
import type { EmailService } from '../../services/email.service.js';
import { createStorageService } from '../../services/storage.service.js';
import { RfqQuotationService } from './rfq-quotation.service.js';

const idParamSchema = z.object({ id: objectIdSchema });
const compareQuerySchema = z.object({
  from: z.coerce.number().int().min(1),
  to: z.coerce.number().int().min(1),
});

export function createPortalRfqQuotationRouter(
  env: AppEnv,
  emailService: EmailService,
): Router {
  const router = Router();
  const storage = createStorageService(env);
  const service = new RfqQuotationService(env, emailService, storage);

  router.use(authenticate(env));
  router.use(requireBuyerScope());

  // Published commodity catalogue for Portal RFQ builder
  router.get('/products', async (req, res, next) => {
    try {
      const products = await ProductModel.find({
        status: 'published',
        visibility: 'public',
      })
        .populate('categoryId', 'name slug')
        .sort({ featured: -1, sortOrder: 1, name: 1 })
        .select('name slug grades varieties packagingOptions moq origin categoryId');

      res.status(200).json({
        success: true,
        data: products.map((p) => {
          const cat = p.categoryId as unknown as { name?: string; slug?: string } | null;
          return {
            id: String(p._id),
            name: p.name,
            slug: p.slug,
            category: cat ? { name: cat.name ?? '', slug: cat.slug ?? '' } : null,
            origin: p.origin,
            grades: p.grades ?? [],
            varieties: (p.varieties ?? []).map((v) => ({
              name: v.name,
              grade: v.grade,
              moistureMax: v.moistureMax,
              brokenMax: v.brokenMax,
              proteinMin: v.proteinMin,
            })),
            packagingOptions: p.packagingOptions ?? [],
            moq: p.moq,
          };
        }),
        meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
      });
    } catch (err) {
      next(err);
    }
  });

  // Buyer RFQ endpoints (strictly self-scoped)
  router.post(
    '/rfqs/attachments',
    uploadSingleDocument('file'),
    async (req, res, next) => {
      try {
        const buyerId = req.auth!.buyerId!;
        const file = req.file!;
        const stored = await storage.uploadObject({
          scope: 'private',
          folder: `rfqs/buyer-${buyerId}`,
          originalFilename: file.originalname,
          buffer: file.buffer,
          contentType: file.mimetype,
        });
        const registered = await service.registerRfqAttachment({
          buyerId,
          uploadedBy: req.auth!.userId,
          storageDriver: stored.storageDriver,
          storageKey: stored.storageKey,
          originalFilename: file.originalname,
          mimeType: file.mimetype,
          sizeBytes: stored.sizeBytes,
          buffer: file.buffer,
          visibility: 'buyer_authorized',
        });
        res.status(201).json({
          success: true,
          data: registered,
          meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/rfqs',
    validateRequest({ query: rfqQuerySchema }),
    async (req, res, next) => {
      try {
        const query = req.query as unknown as z.infer<typeof rfqQuerySchema>;
        const result = await service.listRfqs({
          ...query,
          buyerIdOverride: req.auth!.buyerId!,
          includeInternal: false,
        });
        res.status(200).json({
          success: true,
          data: result.data,
          meta: { ...result.meta, requestId: typeof req.id === 'string' ? req.id : undefined },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/rfqs',
    validateRequest({ body: rfqCreateSchema }),
    async (req, res, next) => {
      try {
        const buyerId = req.auth!.buyerId!;
        const actorUser = await UserModel.findById(req.auth!.userId).select('fullName').lean();
        const created = await service.createRfq(
          { ...req.body, buyerId },
          {
            buyerId,
            source: 'buyer_portal',
            actor: {
              userId: req.auth!.userId,
              email: req.auth!.email,
              fullName: actorUser?.fullName ?? req.auth!.email,
            },
            includeInternal: false,
          },
        );
        await recordAuditEvent({
          req,
          action: 'rfq.portal.create',
          resourceType: 'rfq',
          resourceId: created.id,
          changes: { rfqNumber: created.rfqNumber, buyerId },
        });
        res.status(201).json({
          success: true,
          data: created,
          meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/rfqs/:id',
    validateRequest({ params: idParamSchema }),
    async (req, res, next) => {
      try {
        const rfq = await service.getRfqById(String(req.params.id), {
          buyerIdScope: req.auth!.buyerId!,
          includeInternal: false,
        });
        res.status(200).json({
          success: true,
          data: rfq,
          meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  // Buyer Quotation endpoints (strictly self-scoped, blocks unsent drafts)
  router.get(
    '/quotations',
    validateRequest({ query: quotationQuerySchema }),
    async (req, res, next) => {
      try {
        const query = req.query as unknown as z.infer<typeof quotationQuerySchema>;
        const result = await service.listQuotations({
          ...query,
          buyerIdOverride: req.auth!.buyerId!,
          includeInternal: false,
        });
        res.status(200).json({
          success: true,
          data: result.data,
          meta: { ...result.meta, requestId: typeof req.id === 'string' ? req.id : undefined },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/quotations/:id',
    validateRequest({ params: idParamSchema }),
    async (req, res, next) => {
      try {
        const quotation = await service.getQuotationById(String(req.params.id), {
          buyerIdScope: req.auth!.buyerId!,
          includeInternal: false,
        });
        res.status(200).json({
          success: true,
          data: quotation,
          meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/quotations/:id/compare',
    validateRequest({ params: idParamSchema, query: compareQuerySchema }),
    async (req, res, next) => {
      try {
        const { from, to } = req.query as unknown as z.infer<typeof compareQuerySchema>;
        const diff = await service.compareRevisions(
          String(req.params.id),
          from,
          to,
          req.auth!.buyerId!,
        );
        res.status(200).json({
          success: true,
          data: diff,
          meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/quotations/:id/pdf',
    validateRequest({ params: idParamSchema }),
    async (req, res, next) => {
      try {
        const result = await service.getPdfDownloadForQuotation(String(req.params.id), {
          buyerIdScope: req.auth!.buyerId!,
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

  router.post(
    '/quotations/:id/respond',
    validateRequest({ params: idParamSchema, body: buyerQuotationResponseSchema }),
    async (req, res, next) => {
      try {
        const actorUser = await UserModel.findById(req.auth!.userId).select('fullName').lean();
        const updated = await service.respondToQuotationAsBuyer(
          String(req.params.id),
          req.auth!.buyerId!,
          {
            userId: req.auth!.userId,
            fullName: actorUser?.fullName ?? req.auth!.email,
            email: req.auth!.email,
          },
          req.body,
        );
        await recordAuditEvent({
          req,
          action: `quotation.buyer.${req.body.action}`,
          resourceType: 'quotation',
          resourceId: updated.id,
          changes: {
            quoteNumber: updated.quoteNumber,
            revisionNumber: updated.revisionNumber,
            action: req.body.action,
          },
        });
        res.status(200).json({
          success: true,
          data: updated,
          meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  // Authorized buyer documents directory (filtered strictly to buyer_authorized)
  router.get('/documents', async (req, res, next) => {
    try {
      const docs = await DocumentModel.find({
        buyerId: req.auth!.buyerId!,
        visibility: 'buyer_authorized',
      })
        .sort({ createdAt: -1 })
        .select('title category originalFilename mimeType sizeBytes rfqId quotationId createdAt');

      res.status(200).json({
        success: true,
        data: docs.map((d) => ({
          id: String(d._id),
          title: d.title,
          category: d.category,
          originalFilename: d.originalFilename,
          mimeType: d.mimeType,
          sizeBytes: d.sizeBytes,
          rfqId: d.rfqId ? String(d.rfqId) : null,
          quotationId: d.quotationId ? String(d.quotationId) : null,
          createdAt: ((d.get('createdAt') as Date | undefined) ?? new Date()).toISOString(),
        })),
        meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
      });
    } catch (err) {
      next(err);
    }
  });

  // Buyer status notifications feed
  router.get('/notifications', async (req, res, next) => {
    try {
      const notes = await NotificationModel.find({
        recipientUserId: req.auth!.userId,
        channel: 'in_app',
      })
        .sort({ createdAt: -1 })
        .limit(50);

      res.status(200).json({
        success: true,
        data: notes.map((n) => ({
          id: String(n._id),
          eventType: n.eventType,
          subject: n.subject,
          payload: n.payload,
          readAt: n.readAt ? n.readAt.toISOString() : null,
          createdAt: ((n.get('createdAt') as Date | undefined) ?? new Date()).toISOString(),
        })),
        meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
      });
    } catch (err) {
      next(err);
    }
  });

  router.patch(
    '/notifications/:id/read',
    validateRequest({ params: idParamSchema }),
    async (req, res, next) => {
      try {
        const note = await NotificationModel.findById(req.params.id);
        if (!note) {
          throw new AppError(404, 'NOTIFICATION_NOT_FOUND', 'Notification not found');
        }
        if (String(note.recipientUserId) !== req.auth!.userId) {
          throw new AppError(403, 'FORBIDDEN', 'You can only update your own notifications');
        }
        note.readAt = note.readAt ?? new Date();
        await note.save();
        res.status(200).json({
          success: true,
          data: { id: String(note._id), readAt: note.readAt.toISOString() },
          meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
