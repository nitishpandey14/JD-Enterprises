import { Router, type Request } from 'express';
import { z } from 'zod';
import { PERMISSIONS } from '@jd/shared';
import { UserModel } from '@jd/database';
import {
  objectIdSchema,
  orderAssignSchema,
  orderConvertFromQuotationSchema,
  orderCreateManualSchema,
  orderDashboardQuerySchema,
  orderDocumentUploadSchema,
  orderNoteSchema,
  orderPaymentRecordSchema,
  orderQuerySchema,
  orderStatusUpdateSchema,
  orderUpdateSchema,
} from '@jd/validators';
import type { AppEnv } from '../../config/env.js';
import { authenticate } from '../../middleware/auth.js';
import {
  requireAnyPermission,
  requireMfaComplete,
  requirePermissions,
} from '../../middleware/authorize.js';
import { AppError } from '../../middleware/errorHandler.js';
import { uploadSingleDocument } from '../../middleware/upload.js';
import { validateRequest } from '../../middleware/validate.js';
import { recordAuditEvent } from '../../services/audit.service.js';
import type { EmailService } from '../../services/email.service.js';
import { createStorageService } from '../../services/storage.service.js';
import type { CrmActor } from '../crm/crm.service.js';
import { OrderService } from './order.service.js';

const idParamSchema = z.object({ id: objectIdSchema });
const quoteIdParamSchema = z.object({ quotationId: objectIdSchema });
const orderDocParamsSchema = z.object({
  id: objectIdSchema,
  docId: objectIdSchema,
});
const orderPaymentParamsSchema = z.object({
  id: objectIdSchema,
  paymentId: objectIdSchema,
});
const exportQuerySchema = orderQuerySchema.extend({
  format: z.enum(['csv', 'xlsx']).default('csv'),
});

function actorFromReq(req: Request): CrmActor {
  const withName = req as Request & { actorFullName?: string };
  return {
    userId: req.auth?.userId ?? null,
    email: req.auth?.email ?? null,
    fullName: withName.actorFullName ?? req.auth?.email ?? null,
  };
}

export function createAdminOrdersRouter(
  env: AppEnv,
  emailService: EmailService,
): Router {
  const router = Router();
  const storage = createStorageService(env);
  const service = new OrderService(env, emailService, storage);

  router.use(authenticate(env));
  router.use(requireMfaComplete());
  router.use(async (req, _res, next) => {
    try {
      if (req.auth?.userId) {
        const actorUser = await UserModel.findById(req.auth.userId).select('fullName').lean();
        if (actorUser?.fullName) {
          (req as Request & { actorFullName?: string }).actorFullName = actorUser.fullName;
        }
      }
      next();
    } catch (err) {
      next(err);
    }
  });

  router.get(
    '/orders/dashboard',
    requireAnyPermission(PERMISSIONS.ORDERS_READ, PERMISSIONS.REPORTS_READ),
    validateRequest({ query: orderDashboardQuerySchema }),
    async (req, res, next) => {
      try {
        const query = req.query as unknown as z.infer<typeof orderDashboardQuerySchema>;
        const kpis = await service.getDashboardKpis(query);
        res.status(200).json({
          success: true,
          data: kpis,
          meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/orders/export',
    requirePermissions(PERMISSIONS.ORDERS_READ, PERMISSIONS.ORDERS_EXPORT),
    validateRequest({ query: exportQuerySchema }),
    async (req, res, next) => {
      try {
        const query = req.query as unknown as z.infer<typeof exportQuerySchema>;
        const exported = await service.exportOrders(query, query.format);
        await recordAuditEvent({
          req,
          action: 'order.export',
          resourceType: 'order',
          changes: { format: query.format },
        });
        const safeFilename = exported.filename.replace(/[^a-zA-Z0-9._-]+/g, '_');
        res.setHeader('Content-Type', exported.mimeType);
        res.setHeader('Content-Disposition', `attachment; filename="${safeFilename}"`);
        res.setHeader('Cache-Control', 'private, no-store');
        res.status(200).send(exported.buffer);
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/orders',
    requirePermissions(PERMISSIONS.ORDERS_READ),
    validateRequest({ query: orderQuerySchema }),
    async (req, res, next) => {
      try {
        const query = req.query as unknown as z.infer<typeof orderQuerySchema>;
        const result = await service.listOrders(query);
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

  router.post(
    '/orders',
    requirePermissions(PERMISSIONS.ORDERS_WRITE),
    validateRequest({ body: orderCreateManualSchema }),
    async (req, res, next) => {
      try {
        const created = await service.createManualOrder(req.body, actorFromReq(req));
        await recordAuditEvent({
          req,
          action: 'order.create_manual',
          resourceType: 'order',
          resourceId: created.id,
          changes: {
            orderNumber: created.orderNumber,
            buyerId: created.buyer.id,
            totalAmount: created.totalAmount,
            currency: created.currency,
          },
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

  router.post(
    '/orders/from-quotation/:quotationId',
    requirePermissions(PERMISSIONS.ORDERS_WRITE),
    validateRequest({ params: quoteIdParamSchema, body: orderConvertFromQuotationSchema }),
    async (req, res, next) => {
      try {
        const created = await service.convertQuotationToOrder(
          String(req.params.quotationId),
          req.body,
          actorFromReq(req),
        );
        await recordAuditEvent({
          req,
          action: 'order.create_from_quotation',
          resourceType: 'order',
          resourceId: created.id,
          changes: {
            orderNumber: created.orderNumber,
            quotationId: String(req.params.quotationId),
            quoteNumber: created.commercialSnapshot.quoteNumber,
            acceptedRevisionNumber: created.commercialSnapshot.acceptedRevisionNumber,
            totalAmount: created.totalAmount,
          },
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
    '/orders/:id',
    requirePermissions(PERMISSIONS.ORDERS_READ),
    validateRequest({ params: idParamSchema }),
    async (req, res, next) => {
      try {
        const order = await service.getOrderById(String(req.params.id));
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

  router.patch(
    '/orders/:id',
    requirePermissions(PERMISSIONS.ORDERS_WRITE),
    validateRequest({ params: idParamSchema, body: orderUpdateSchema }),
    async (req, res, next) => {
      try {
        const updated = await service.updateOrderMetadata(
          String(req.params.id),
          req.body,
          actorFromReq(req),
        );
        await recordAuditEvent({
          req,
          action: 'order.update',
          resourceType: 'order',
          resourceId: updated.id,
          changes: req.body,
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

  router.patch(
    '/orders/:id/status',
    requirePermissions(PERMISSIONS.ORDERS_WRITE),
    validateRequest({ params: idParamSchema, body: orderStatusUpdateSchema }),
    async (req, res, next) => {
      try {
        const updated = await service.updateOrderStatus(
          String(req.params.id),
          req.body,
          actorFromReq(req),
        );
        await recordAuditEvent({
          req,
          action: 'order.status.update',
          resourceType: 'order',
          resourceId: updated.id,
          changes: { orderNumber: updated.orderNumber, orderStatus: updated.orderStatus },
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

  router.patch(
    '/orders/:id/assign',
    requirePermissions(PERMISSIONS.ORDERS_ASSIGN),
    validateRequest({ params: idParamSchema, body: orderAssignSchema }),
    async (req, res, next) => {
      try {
        const updated = await service.assignOrder(
          String(req.params.id),
          req.body,
          actorFromReq(req),
        );
        await recordAuditEvent({
          req,
          action: 'order.assign',
          resourceType: 'order',
          resourceId: updated.id,
          changes: { assignedTo: req.body.assignedTo },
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

  router.post(
    '/orders/:id/notes',
    requirePermissions(PERMISSIONS.ORDERS_WRITE),
    validateRequest({ params: idParamSchema, body: orderNoteSchema }),
    async (req, res, next) => {
      try {
        const updated = await service.addInternalNote(
          String(req.params.id),
          req.body,
          actorFromReq(req),
        );
        await recordAuditEvent({
          req,
          action: 'order.note.add',
          resourceType: 'order',
          resourceId: updated.id,
          changes: { orderNumber: updated.orderNumber },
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

  router.get(
    '/orders/:id/payments',
    requireAnyPermission(PERMISSIONS.ORDERS_READ, PERMISSIONS.PAYMENTS_READ),
    validateRequest({ params: idParamSchema }),
    async (req, res, next) => {
      try {
        const order = await service.getOrderById(String(req.params.id));
        res.status(200).json({
          success: true,
          data: {
            orderId: order.id,
            orderNumber: order.orderNumber,
            currency: order.currency,
            summary: order.paymentSummary,
            payments: order.payments ?? [],
          },
          meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/orders/:id/payments',
    requireAnyPermission(PERMISSIONS.PAYMENTS_WRITE, PERMISSIONS.FINANCE_WRITE),
    validateRequest({ params: idParamSchema, body: orderPaymentRecordSchema }),
    async (req, res, next) => {
      try {
        const updated = await service.recordOrderPayment(
          String(req.params.id),
          req.body,
          actorFromReq(req),
        );
        await recordAuditEvent({
          req,
          action: 'order.payment.record',
          resourceType: 'order',
          resourceId: updated.id,
          changes: {
            orderNumber: updated.orderNumber,
            type: req.body.type,
            amount: req.body.amount,
            paidAmount: req.body.paidAmount,
            verified: Boolean(req.body.verified),
            paymentStatus: updated.paymentStatus,
          },
        });
        res.status(201).json({
          success: true,
          data: updated,
          meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch(
    '/orders/:id/payments/:paymentId/verify',
    requireAnyPermission(PERMISSIONS.PAYMENTS_WRITE, PERMISSIONS.FINANCE_WRITE),
    validateRequest({ params: orderPaymentParamsSchema }),
    async (req, res, next) => {
      try {
        const updated = await service.verifyPaymentRecord(
          String(req.params.id),
          String(req.params.paymentId),
          actorFromReq(req),
        );
        await recordAuditEvent({
          req,
          action: 'order.payment.verify',
          resourceType: 'order',
          resourceId: updated.id,
          changes: {
            orderNumber: updated.orderNumber,
            paymentId: String(req.params.paymentId),
            paymentStatus: updated.paymentStatus,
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

  router.post(
    '/orders/:id/generate-pdf',
    requirePermissions(PERMISSIONS.ORDERS_WRITE),
    validateRequest({ params: idParamSchema }),
    async (req, res, next) => {
      try {
        const result = await service.generateAndStorePdf(
          String(req.params.id),
          actorFromReq(req),
        );
        await recordAuditEvent({
          req,
          action: 'order.pdf.generate',
          resourceType: 'order',
          resourceId: result.order.id,
          changes: { filename: result.filename, documentId: result.documentId },
        });
        res.status(200).json({
          success: true,
          data: {
            order: result.order,
            filename: result.filename,
            documentId: result.documentId,
            sizeBytes: result.buffer.length,
          },
          meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/orders/:id/pdf',
    requirePermissions(PERMISSIONS.ORDERS_READ),
    validateRequest({ params: idParamSchema }),
    async (req, res, next) => {
      try {
        const result = await service.getPdfDownloadForOrder(String(req.params.id), {
          actor: actorFromReq(req),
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
    '/orders/:id/documents',
    requireAnyPermission(PERMISSIONS.ORDERS_READ, PERMISSIONS.DOCUMENTS_READ),
    validateRequest({ params: idParamSchema }),
    async (req, res, next) => {
      try {
        const order = await service.getOrderById(String(req.params.id));
        res.status(200).json({
          success: true,
          data: order.documents,
          meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/orders/:id/documents',
    requireAnyPermission(PERMISSIONS.ORDERS_WRITE, PERMISSIONS.DOCUMENTS_WRITE),
    validateRequest({ params: idParamSchema }),
    uploadSingleDocument('file'),
    async (req, res, next) => {
      try {
        if (!req.file) {
          throw new AppError(400, 'FILE_REQUIRED', 'Document file is required');
        }
        const parsed = orderDocumentUploadSchema.safeParse(req.body ?? {});
        if (!parsed.success) {
          throw new AppError(
            400,
            'VALIDATION_ERROR',
            parsed.error.issues[0]?.message ?? 'Invalid document metadata',
          );
        }
        const updated = await service.uploadOrderDocument({
          orderId: String(req.params.id),
          title: parsed.data.title,
          category: parsed.data.category,
          visibility: parsed.data.visibility,
          file: req.file,
          actor: actorFromReq(req),
        });
        await recordAuditEvent({
          req,
          action: 'order.document.upload',
          resourceType: 'order',
          resourceId: updated.id,
          changes: {
            orderNumber: updated.orderNumber,
            title: parsed.data.title,
            category: parsed.data.category,
            visibility: parsed.data.visibility,
          },
        });
        res.status(201).json({
          success: true,
          data: updated,
          meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/orders/:id/documents/:docId/download',
    requireAnyPermission(PERMISSIONS.ORDERS_READ, PERMISSIONS.DOCUMENTS_READ),
    validateRequest({ params: orderDocParamsSchema }),
    async (req, res, next) => {
      try {
        const result = await service.downloadOrderDocument(
          String(req.params.id),
          String(req.params.docId),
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
