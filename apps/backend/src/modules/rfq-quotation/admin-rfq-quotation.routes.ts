import { Router, type Request } from 'express';
import { z } from 'zod';
import { PERMISSIONS } from '@jd/shared';
import { RfqModel, UserModel } from '@jd/database';
import {
  objectIdSchema,
  quotationDashboardQuerySchema,
  quotationPayloadSchema,
  quotationQuerySchema,
  quotationReviseSchema,
  quotationSendSchema,
  quotationUpdateDraftSchema,
  rfqAssignSchema,
  rfqCommentSchema,
  rfqConvertFromEnquirySchema,
  rfqCreateSchema,
  rfqQuerySchema,
  rfqStatusUpdateSchema,
  rfqUpdateSchema,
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
import { RfqQuotationService } from './rfq-quotation.service.js';

const idParamSchema = z.object({ id: objectIdSchema });
const enquiryIdParamSchema = z.object({ enquiryId: objectIdSchema });
const compareQuerySchema = z.object({
  from: z.coerce.number().int().min(1),
  to: z.coerce.number().int().min(1),
});

function actorFromReq(req: Request): CrmActor {
  const withName = req as Request & { actorFullName?: string };
  return {
    userId: req.auth?.userId ?? null,
    email: req.auth?.email ?? null,
    fullName: withName.actorFullName ?? req.auth?.email ?? null,
  };
}

export function createAdminRfqQuotationRouter(
  env: AppEnv,
  emailService: EmailService,
): Router {
  const router = Router();
  const storage = createStorageService(env);
  const service = new RfqQuotationService(env, emailService, storage);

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

  // =========================================================================
  // RFQ & QUOTATION DASHBOARD KPIs
  // =========================================================================
  router.get(
    '/quotations/dashboard',
    requireAnyPermission(
      PERMISSIONS.QUOTATIONS_READ,
      PERMISSIONS.RFQS_READ,
      PERMISSIONS.REPORTS_READ,
    ),
    validateRequest({ query: quotationDashboardQuerySchema }),
    async (req, res, next) => {
      try {
        const query = req.query as unknown as z.infer<typeof quotationDashboardQuerySchema>;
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

  // =========================================================================
  // ADMIN RFQ MANAGEMENT
  // =========================================================================
  router.get(
    '/rfqs',
    requirePermissions(PERMISSIONS.RFQS_READ),
    validateRequest({ query: rfqQuerySchema }),
    async (req, res, next) => {
      try {
        const query = req.query as unknown as z.infer<typeof rfqQuerySchema>;
        const result = await service.listRfqs({ ...query, includeInternal: true });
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
    requirePermissions(PERMISSIONS.RFQS_WRITE),
    validateRequest({ body: rfqCreateSchema }),
    async (req, res, next) => {
      try {
        if (!req.body.buyerId) {
          throw new AppError(400, 'BUYER_ID_REQUIRED', 'Buyer profile is required when creating an RFQ');
        }
        const created = await service.createRfq(req.body, {
          buyerId: String(req.body.buyerId),
          source: 'admin_panel',
          actor: actorFromReq(req),
          includeInternal: true,
        });
        await recordAuditEvent({
          req,
          action: 'rfq.admin.create',
          resourceType: 'rfq',
          resourceId: created.id,
          changes: { rfqNumber: created.rfqNumber, buyerId: created.buyer.id },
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
    '/rfqs/from-enquiry/:enquiryId',
    requirePermissions(PERMISSIONS.RFQS_WRITE),
    validateRequest({ params: enquiryIdParamSchema, body: rfqConvertFromEnquirySchema }),
    async (req, res, next) => {
      try {
        const created = await service.convertEnquiryToRfq(
          String(req.params.enquiryId),
          req.body,
          actorFromReq(req),
        );
        await recordAuditEvent({
          req,
          action: 'rfq.convert_from_enquiry',
          resourceType: 'rfq',
          resourceId: created.id,
          changes: {
            rfqNumber: created.rfqNumber,
            enquiryId: req.params.enquiryId,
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
    '/rfqs/:id',
    requirePermissions(PERMISSIONS.RFQS_READ),
    validateRequest({ params: idParamSchema }),
    async (req, res, next) => {
      try {
        const rfq = await service.getRfqById(String(req.params.id), { includeInternal: true });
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

  router.patch(
    '/rfqs/:id',
    requirePermissions(PERMISSIONS.RFQS_WRITE),
    validateRequest({ params: idParamSchema, body: rfqUpdateSchema }),
    async (req, res, next) => {
      try {
        const updated = await service.updateRfq(String(req.params.id), req.body, actorFromReq(req));
        await recordAuditEvent({
          req,
          action: 'rfq.admin.update',
          resourceType: 'rfq',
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

  router.post(
    '/rfqs/:id/status',
    requirePermissions(PERMISSIONS.RFQS_WRITE),
    validateRequest({ params: idParamSchema, body: rfqStatusUpdateSchema }),
    async (req, res, next) => {
      try {
        const updated = await service.updateRfqStatus(
          String(req.params.id),
          req.body,
          actorFromReq(req),
        );
        await recordAuditEvent({
          req,
          action: 'rfq.status.update',
          resourceType: 'rfq',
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

  router.post(
    '/rfqs/:id/assign',
    requirePermissions(PERMISSIONS.RFQS_ASSIGN),
    validateRequest({ params: idParamSchema, body: rfqAssignSchema }),
    async (req, res, next) => {
      try {
        const updated = await service.assignRfq(String(req.params.id), req.body, actorFromReq(req));
        await recordAuditEvent({
          req,
          action: 'rfq.assign',
          resourceType: 'rfq',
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

  router.post(
    '/rfqs/:id/comments',
    requirePermissions(PERMISSIONS.RFQS_WRITE),
    validateRequest({ params: idParamSchema, body: rfqCommentSchema }),
    async (req, res, next) => {
      try {
        const updated = await service.addRfqComment(
          String(req.params.id),
          req.body,
          actorFromReq(req),
        );
        await recordAuditEvent({
          req,
          action: 'rfq.comment.add',
          resourceType: 'rfq',
          resourceId: updated.id,
          changes: { isBuyerVisible: req.body.isBuyerVisible },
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
    '/rfqs/:id/attachments',
    requirePermissions(PERMISSIONS.RFQS_WRITE),
    validateRequest({ params: idParamSchema }),
    uploadSingleDocument('file'),
    async (req, res, next) => {
      try {
        const id = String(req.params.id);
        const rfqExists = await RfqModel.findById(id).select('_id');
        if (!rfqExists) {
          throw new AppError(404, 'RFQ_NOT_FOUND', 'RFQ record not found');
        }
        const file = req.file!;
        const stored = await storage.uploadObject({
          scope: 'private',
          folder: `rfqs/${id}`,
          originalFilename: file.originalname,
          buffer: file.buffer,
          contentType: file.mimetype,
        });
        const updated = await service.attachAdminDocumentToRfq(
          id,
          {
            storageDriver: stored.storageDriver,
            storageKey: stored.storageKey,
            originalFilename: file.originalname,
            mimeType: file.mimetype,
            sizeBytes: stored.sizeBytes,
            buffer: file.buffer,
            visibility: 'buyer_authorized',
          },
          actorFromReq(req),
        );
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

  // =========================================================================
  // ADMIN QUOTATION MANAGEMENT, PDF & REVISIONS
  // =========================================================================
  router.get(
    '/quotations',
    requirePermissions(PERMISSIONS.QUOTATIONS_READ),
    validateRequest({ query: quotationQuerySchema }),
    async (req, res, next) => {
      try {
        const query = req.query as unknown as z.infer<typeof quotationQuerySchema>;
        const result = await service.listQuotations({ ...query, includeInternal: true });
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
    '/quotations',
    requirePermissions(PERMISSIONS.QUOTATIONS_WRITE),
    validateRequest({ body: quotationPayloadSchema }),
    async (req, res, next) => {
      try {
        const created = await service.createQuotation(req.body, actorFromReq(req));
        await recordAuditEvent({
          req,
          action: 'quotation.create',
          resourceType: 'quotation',
          resourceId: created.id,
          changes: {
            quoteNumber: created.quoteNumber,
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

  router.get(
    '/quotations/:id',
    requirePermissions(PERMISSIONS.QUOTATIONS_READ),
    validateRequest({ params: idParamSchema }),
    async (req, res, next) => {
      try {
        const quotation = await service.getQuotationById(String(req.params.id), {
          includeInternal: true,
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

  router.patch(
    '/quotations/:id',
    requirePermissions(PERMISSIONS.QUOTATIONS_WRITE),
    validateRequest({ params: idParamSchema, body: quotationUpdateDraftSchema }),
    async (req, res, next) => {
      try {
        const updated = await service.updateDraftQuotation(
          String(req.params.id),
          req.body,
          actorFromReq(req),
        );
        await recordAuditEvent({
          req,
          action: 'quotation.draft.update',
          resourceType: 'quotation',
          resourceId: updated.id,
          changes: {
            quoteNumber: updated.quoteNumber,
            revisionNumber: updated.revisionNumber,
            totalAmount: updated.totalAmount,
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
    '/quotations/:id/generate-pdf',
    requirePermissions(PERMISSIONS.QUOTATIONS_WRITE),
    validateRequest({ params: idParamSchema }),
    async (req, res, next) => {
      try {
        const result = await service.generateAndStorePdf(
          String(req.params.id),
          actorFromReq(req),
        );
        await recordAuditEvent({
          req,
          action: 'quotation.pdf.generate',
          resourceType: 'quotation',
          resourceId: result.quotation.id,
          changes: { filename: result.filename, documentId: result.documentId },
        });
        res.status(200).json({
          success: true,
          data: {
            quotation: result.quotation,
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
    '/quotations/:id/pdf',
    requirePermissions(PERMISSIONS.QUOTATIONS_READ),
    validateRequest({ params: idParamSchema }),
    async (req, res, next) => {
      try {
        const result = await service.getPdfDownloadForQuotation(String(req.params.id), {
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

  router.post(
    '/quotations/:id/send',
    requirePermissions(PERMISSIONS.QUOTATIONS_WRITE),
    validateRequest({ params: idParamSchema, body: quotationSendSchema }),
    async (req, res, next) => {
      try {
        const sent = await service.sendQuotation(
          String(req.params.id),
          req.body,
          actorFromReq(req),
        );
        await recordAuditEvent({
          req,
          action: 'quotation.send',
          resourceType: 'quotation',
          resourceId: sent.id,
          changes: {
            quoteNumber: sent.quoteNumber,
            revisionNumber: sent.revisionNumber,
            status: sent.status,
          },
        });
        res.status(200).json({
          success: true,
          data: sent,
          meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/quotations/:id/revise',
    requirePermissions(PERMISSIONS.QUOTATIONS_WRITE),
    validateRequest({ params: idParamSchema, body: quotationReviseSchema }),
    async (req, res, next) => {
      try {
        const revised = await service.reviseQuotation(
          String(req.params.id),
          req.body,
          actorFromReq(req),
        );
        await recordAuditEvent({
          req,
          action: 'quotation.revise',
          resourceType: 'quotation',
          resourceId: revised.id,
          changes: {
            quoteNumber: revised.quoteNumber,
            revisionNumber: revised.revisionNumber,
            revisionNote: req.body.revisionNote,
          },
        });
        res.status(200).json({
          success: true,
          data: revised,
          meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/quotations/:id/compare',
    requirePermissions(PERMISSIONS.QUOTATIONS_READ),
    validateRequest({ params: idParamSchema, query: compareQuerySchema }),
    async (req, res, next) => {
      try {
        const { from, to } = req.query as unknown as z.infer<typeof compareQuerySchema>;
        const diff = await service.compareRevisions(String(req.params.id), from, to);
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

  router.post(
    '/quotations/:id/expiry-reminder',
    requirePermissions(PERMISSIONS.QUOTATIONS_WRITE),
    validateRequest({ params: idParamSchema }),
    async (req, res, next) => {
      try {
        const updated = await service.sendExpiryReminder(
          String(req.params.id),
          actorFromReq(req),
        );
        await recordAuditEvent({
          req,
          action: 'quotation.expiry_reminder',
          resourceType: 'quotation',
          resourceId: updated.id,
          changes: { quoteNumber: updated.quoteNumber },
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

  return router;
}
