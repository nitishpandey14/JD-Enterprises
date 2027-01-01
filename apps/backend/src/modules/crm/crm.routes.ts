import { Router, type Request } from 'express';
import { z } from 'zod';
import { PERMISSIONS } from '@jd/shared';
import { DocumentModel, UserModel } from '@jd/database';
import {
  adminEnquiryCreateSchema,
  adminEnquiryUpdateSchema,
  buyerCommunicationSchema,
  buyerCreateSchema,
  buyerNoteSchema,
  buyerQuerySchema,
  buyerUpdateSchema,
  crmConfigUpdateSchema,
  crmDashboardQuerySchema,
  enquiryAssignSchema,
  enquiryConvertToBuyerSchema,
  enquiryFollowUpSchema,
  enquiryNoteSchema,
  enquiryQuerySchema,
  objectIdSchema,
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
import { CrmService, type CrmActor } from './crm.service.js';

const idParamSchema = z.object({ id: objectIdSchema });
const exportFormatQuery = enquiryQuerySchema.extend({
  format: z.enum(['csv', 'xlsx']).default('csv'),
});
const buyerExportQuery = z.object({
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

export function createAdminCrmRouter(env: AppEnv, emailService: EmailService): Router {
  const router = Router();
  const crmService = new CrmService(env, emailService);
  const storage = createStorageService(env);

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
    '/dashboard',
    requireAnyPermission(PERMISSIONS.ENQUIRIES_READ, PERMISSIONS.CRM_READ, PERMISSIONS.REPORTS_READ),
    validateRequest({ query: crmDashboardQuerySchema }),
    async (req, res, next) => {
      try {
        const query = req.query as unknown as z.infer<typeof crmDashboardQuerySchema>;
        const kpis = await crmService.getDashboardKpis(query);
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
    '/config',
    requireAnyPermission(PERMISSIONS.ENQUIRIES_READ, PERMISSIONS.CRM_READ),
    async (req, res, next) => {
      try {
        const cfg = await crmService.getCrmConfig();
        res.status(200).json({
          success: true,
          data: cfg,
          meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch(
    '/config',
    requireAnyPermission(PERMISSIONS.SETTINGS_WRITE, PERMISSIONS.CRM_WRITE),
    validateRequest({ body: crmConfigUpdateSchema }),
    async (req, res, next) => {
      try {
        const cfg = await crmService.updateCrmConfig(req.body, actorFromReq(req));
        await recordAuditEvent({
          req,
          action: 'crm.config.update',
          resourceType: 'crm_config',
          resourceId: 'crm',
          changes: req.body,
        });
        res.status(200).json({
          success: true,
          data: cfg,
          meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/staff',
    requireAnyPermission(PERMISSIONS.ENQUIRIES_READ, PERMISSIONS.CRM_READ),
    async (req, res, next) => {
      try {
        const staff = await crmService.listStaffForAssignment();
        res.status(200).json({
          success: true,
          data: staff,
          meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/leads/reports',
    requireAnyPermission(PERMISSIONS.ENQUIRIES_READ, PERMISSIONS.CRM_READ, PERMISSIONS.REPORTS_READ),
    async (req, res, next) => {
      try {
        const report = await crmService.getLeadReports();
        res.status(200).json({
          success: true,
          data: report,
          meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/enquiries/export',
    requirePermissions(PERMISSIONS.ENQUIRIES_READ, PERMISSIONS.CRM_EXPORT),
    validateRequest({ query: exportFormatQuery }),
    async (req, res, next) => {
      try {
        const { format, ...filters } = req.query as unknown as z.infer<typeof exportFormatQuery>;
        const result = await crmService.exportEnquiries(filters, format);

        await recordAuditEvent({
          req,
          action: 'crm.enquiries.export',
          resourceType: 'enquiry',
          changes: { format, status: filters.status },
        });

        res.setHeader('Content-Type', result.mimeType);
        res.setHeader('Content-Disposition', `attachment; filename="${result.filename}"`);
        res.setHeader('Cache-Control', 'private, no-store');
        res.status(200).send(result.buffer);
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/enquiries',
    requirePermissions(PERMISSIONS.ENQUIRIES_READ),
    validateRequest({ query: enquiryQuerySchema }),
    async (req, res, next) => {
      try {
        const query = req.query as unknown as z.infer<typeof enquiryQuerySchema>;
        const result = await crmService.listEnquiries(query);
        res.status(200).json({
          success: true,
          data: result.data,
          meta: {
            ...result.meta,
            requestId: typeof req.id === 'string' ? req.id : undefined,
          },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/enquiries',
    requirePermissions(PERMISSIONS.ENQUIRIES_WRITE),
    validateRequest({ body: adminEnquiryCreateSchema }),
    async (req, res, next) => {
      try {
        const created = await crmService.createEnquiry(req.body, {
          actor: actorFromReq(req),
          isAdminEntry: true,
        });
        await recordAuditEvent({
          req,
          action: 'crm.enquiry.create',
          resourceType: 'enquiry',
          resourceId: created.id,
          changes: { referenceCode: created.referenceCode, companyName: created.companyName },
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
    '/enquiries/:id',
    requirePermissions(PERMISSIONS.ENQUIRIES_READ),
    validateRequest({ params: idParamSchema }),
    async (req, res, next) => {
      try {
        const detail = await crmService.getEnquiryDetail(String(req.params.id));
        res.status(200).json({
          success: true,
          data: detail,
          meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/enquiries/:id/timeline',
    requirePermissions(PERMISSIONS.ENQUIRIES_READ),
    validateRequest({ params: idParamSchema }),
    async (req, res, next) => {
      try {
        const timeline = await crmService.getEnquiryTimeline(String(req.params.id));
        res.status(200).json({
          success: true,
          data: timeline,
          meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch(
    '/enquiries/:id',
    requirePermissions(PERMISSIONS.ENQUIRIES_WRITE),
    validateRequest({ params: idParamSchema, body: adminEnquiryUpdateSchema }),
    async (req, res, next) => {
      try {
        const id = String(req.params.id);
        const updated = await crmService.updateEnquiry(id, req.body, actorFromReq(req));
        await recordAuditEvent({
          req,
          action: 'crm.enquiry.update',
          resourceType: 'enquiry',
          resourceId: id,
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
    '/enquiries/:id/assign',
    requirePermissions(PERMISSIONS.ENQUIRIES_ASSIGN),
    validateRequest({ params: idParamSchema, body: enquiryAssignSchema }),
    async (req, res, next) => {
      try {
        const id = String(req.params.id);
        const updated = await crmService.assignEnquiry(id, req.body, actorFromReq(req));
        await recordAuditEvent({
          req,
          action: 'crm.enquiry.assign',
          resourceType: 'enquiry',
          resourceId: id,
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
    '/enquiries/:id/notes',
    requirePermissions(PERMISSIONS.ENQUIRIES_WRITE),
    validateRequest({ params: idParamSchema, body: enquiryNoteSchema }),
    async (req, res, next) => {
      try {
        const id = String(req.params.id);
        const updated = await crmService.addEnquiryNote(id, req.body.note, actorFromReq(req));
        await recordAuditEvent({
          req,
          action: 'crm.enquiry.note_add',
          resourceType: 'enquiry',
          resourceId: id,
          changes: { noteLength: req.body.note.length },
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
    '/enquiries/:id/follow-up',
    requirePermissions(PERMISSIONS.ENQUIRIES_WRITE),
    validateRequest({ params: idParamSchema, body: enquiryFollowUpSchema }),
    async (req, res, next) => {
      try {
        const id = String(req.params.id);
        const updated = await crmService.scheduleEnquiryFollowUp(id, req.body, actorFromReq(req));
        await recordAuditEvent({
          req,
          action: 'crm.enquiry.follow_up',
          resourceType: 'enquiry',
          resourceId: id,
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
    '/enquiries/:id/attachments',
    requirePermissions(PERMISSIONS.ENQUIRIES_WRITE),
    validateRequest({ params: idParamSchema }),
    uploadSingleDocument('file'),
    async (req, res, next) => {
      try {
        const id = String(req.params.id);
        const file = req.file!;
        const stored = await storage.uploadObject({
          scope: 'private',
          folder: 'enquiries',
          originalFilename: file.originalname,
          buffer: file.buffer,
          contentType: file.mimetype,
        });

        const updated = await crmService.attachAdminDocumentToEnquiry(
          id,
          {
            storageDriver: stored.storageDriver,
            storageKey: stored.storageKey,
            originalFilename: file.originalname,
            mimeType: file.mimetype,
            sizeBytes: stored.sizeBytes,
            buffer: file.buffer,
          },
          actorFromReq(req),
        );

        await recordAuditEvent({
          req,
          action: 'crm.enquiry.attachment_upload',
          resourceType: 'enquiry',
          resourceId: id,
          changes: { filename: file.originalname, sizeBytes: stored.sizeBytes },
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

  router.post(
    '/enquiries/:id/archive',
    requirePermissions(PERMISSIONS.ENQUIRIES_DELETE),
    validateRequest({ params: idParamSchema }),
    async (req, res, next) => {
      try {
        const id = String(req.params.id);
        const updated = await crmService.archiveOrDeleteEnquiry(id, false, actorFromReq(req));
        await recordAuditEvent({
          req,
          action: 'crm.enquiry.archive',
          resourceType: 'enquiry',
          resourceId: id,
          changes: {},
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

  router.delete(
    '/enquiries/:id',
    requirePermissions(PERMISSIONS.ENQUIRIES_DELETE),
    validateRequest({ params: idParamSchema }),
    async (req, res, next) => {
      try {
        const id = String(req.params.id);
        const result = await crmService.archiveOrDeleteEnquiry(id, true, actorFromReq(req));
        await recordAuditEvent({
          req,
          action: 'crm.enquiry.delete',
          resourceType: 'enquiry',
          resourceId: id,
          changes: {},
        });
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
    '/enquiries/:id/convert-to-buyer',
    requirePermissions(PERMISSIONS.ENQUIRIES_WRITE, PERMISSIONS.BUYERS_WRITE),
    validateRequest({ params: idParamSchema, body: enquiryConvertToBuyerSchema }),
    async (req, res, next) => {
      try {
        const id = String(req.params.id);
        const result = await crmService.convertLeadToBuyer(id, req.body, actorFromReq(req));
        await recordAuditEvent({
          req,
          action: 'crm.lead.convert_to_buyer',
          resourceType: 'enquiry',
          resourceId: id,
          changes: { buyerId: result.buyer.id, companyName: result.buyer.companyName },
        });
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

  router.get(
    '/buyers/export',
    requirePermissions(PERMISSIONS.BUYERS_READ, PERMISSIONS.CRM_EXPORT),
    validateRequest({ query: buyerExportQuery }),
    async (req, res, next) => {
      try {
        const { format } = req.query as unknown as z.infer<typeof buyerExportQuery>;
        const result = await crmService.exportBuyers(format);
        await recordAuditEvent({
          req,
          action: 'crm.buyers.export',
          resourceType: 'buyer',
          changes: { format },
        });
        res.setHeader('Content-Type', result.mimeType);
        res.setHeader('Content-Disposition', `attachment; filename="${result.filename}"`);
        res.setHeader('Cache-Control', 'private, no-store');
        res.status(200).send(result.buffer);
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/buyers',
    requirePermissions(PERMISSIONS.BUYERS_READ),
    validateRequest({ query: buyerQuerySchema }),
    async (req, res, next) => {
      try {
        const query = req.query as unknown as z.infer<typeof buyerQuerySchema>;
        const result = await crmService.listBuyers(query);
        res.status(200).json({
          success: true,
          data: result.data,
          meta: {
            ...result.meta,
            requestId: typeof req.id === 'string' ? req.id : undefined,
          },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/buyers',
    requirePermissions(PERMISSIONS.BUYERS_WRITE),
    validateRequest({ body: buyerCreateSchema }),
    async (req, res, next) => {
      try {
        const created = await crmService.createBuyer(req.body, actorFromReq(req));
        await recordAuditEvent({
          req,
          action: 'crm.buyer.create',
          resourceType: 'buyer',
          resourceId: created.id,
          changes: { companyName: created.companyName, primaryEmail: created.primaryEmail },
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
    '/buyers/:id',
    requirePermissions(PERMISSIONS.BUYERS_READ),
    validateRequest({ params: idParamSchema }),
    async (req, res, next) => {
      try {
        const detail = await crmService.getBuyerDetail(String(req.params.id));
        res.status(200).json({
          success: true,
          data: detail,
          meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/buyers/:id/timeline',
    requirePermissions(PERMISSIONS.BUYERS_READ),
    validateRequest({ params: idParamSchema }),
    async (req, res, next) => {
      try {
        const timeline = await crmService.getBuyerTimeline(String(req.params.id));
        res.status(200).json({
          success: true,
          data: timeline,
          meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch(
    '/buyers/:id',
    requirePermissions(PERMISSIONS.BUYERS_WRITE),
    validateRequest({ params: idParamSchema, body: buyerUpdateSchema }),
    async (req, res, next) => {
      try {
        const id = String(req.params.id);
        const updated = await crmService.updateBuyer(id, req.body, actorFromReq(req));
        await recordAuditEvent({
          req,
          action: 'crm.buyer.update',
          resourceType: 'buyer',
          resourceId: id,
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
    '/buyers/:id/notes',
    requirePermissions(PERMISSIONS.BUYERS_WRITE),
    validateRequest({ params: idParamSchema, body: buyerNoteSchema }),
    async (req, res, next) => {
      try {
        const id = String(req.params.id);
        const updated = await crmService.addBuyerNote(id, req.body.note, actorFromReq(req));
        await recordAuditEvent({
          req,
          action: 'crm.buyer.note_add',
          resourceType: 'buyer',
          resourceId: id,
          changes: { noteLength: req.body.note.length },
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
    '/buyers/:id/communications',
    requirePermissions(PERMISSIONS.BUYERS_WRITE),
    validateRequest({ params: idParamSchema, body: buyerCommunicationSchema }),
    async (req, res, next) => {
      try {
        const id = String(req.params.id);
        const updated = await crmService.logBuyerCommunication(id, req.body, actorFromReq(req));
        await recordAuditEvent({
          req,
          action: 'crm.buyer.communication_log',
          resourceType: 'buyer',
          resourceId: id,
          changes: { channel: req.body.channel },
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
    '/buyers/:id/documents',
    requirePermissions(PERMISSIONS.BUYERS_WRITE),
    validateRequest({ params: idParamSchema }),
    uploadSingleDocument('file'),
    async (req, res, next) => {
      try {
        const id = String(req.params.id);
        const file = req.file!;
        const stored = await storage.uploadObject({
          scope: 'private',
          folder: `buyers/${id}`,
          originalFilename: file.originalname,
          buffer: file.buffer,
          contentType: file.mimetype,
        });

        const title =
          typeof req.body?.title === 'string' && req.body.title.trim()
            ? req.body.title.trim().slice(0, 180)
            : file.originalname;
        const visibility =
          req.body?.visibility === 'buyer_authorized' ? 'buyer_authorized' : 'admin_only';
        const category =
          req.body?.category === 'compliance' ||
          req.body?.category === 'commercial_invoice' ||
          req.body?.category === 'packing_list'
            ? req.body.category
            : 'other';

        const updated = await crmService.attachBuyerDocument(
          id,
          {
            title,
            category,
            visibility,
            storageDriver: stored.storageDriver,
            storageKey: stored.storageKey,
            originalFilename: file.originalname,
            mimeType: file.mimetype,
            sizeBytes: stored.sizeBytes,
            buffer: file.buffer,
          },
          actorFromReq(req),
        );

        await recordAuditEvent({
          req,
          action: 'crm.buyer.document_upload',
          resourceType: 'buyer',
          resourceId: id,
          changes: { filename: file.originalname, visibility },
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

  router.post(
    '/buyers/:id/portal-account',
    requirePermissions(PERMISSIONS.BUYERS_WRITE, PERMISSIONS.USERS_MANAGE),
    validateRequest({
      params: idParamSchema,
      body: z.object({
        email: z.string().trim().email(),
        fullName: z.string().trim().min(2).max(120),
        password: z.string().min(8).max(128),
      }),
    }),
    async (req, res, next) => {
      try {
        const id = String(req.params.id);
        const created = await crmService.provisionBuyerPortalAccount(
          id,
          req.body,
          actorFromReq(req),
        );
        await recordAuditEvent({
          req,
          action: 'crm.buyer.portal_account_create',
          resourceType: 'buyer',
          resourceId: id,
          changes: { portalEmail: created.email, portalUserId: created.userId },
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
    '/buyers/:id/archive',
    requirePermissions(PERMISSIONS.BUYERS_DELETE),
    validateRequest({ params: idParamSchema }),
    async (req, res, next) => {
      try {
        const id = String(req.params.id);
        const updated = await crmService.archiveOrDeleteBuyer(id, false, actorFromReq(req));
        await recordAuditEvent({
          req,
          action: 'crm.buyer.archive',
          resourceType: 'buyer',
          resourceId: id,
          changes: {},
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

  router.delete(
    '/buyers/:id',
    requirePermissions(PERMISSIONS.BUYERS_DELETE),
    validateRequest({ params: idParamSchema }),
    async (req, res, next) => {
      try {
        const id = String(req.params.id);
        const result = await crmService.archiveOrDeleteBuyer(id, true, actorFromReq(req));
        await recordAuditEvent({
          req,
          action: 'crm.buyer.delete',
          resourceType: 'buyer',
          resourceId: id,
          changes: {},
        });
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

  router.get(
    '/documents/:id/download',
    requireAnyPermission(
      PERMISSIONS.ENQUIRIES_READ,
      PERMISSIONS.BUYERS_READ,
      PERMISSIONS.DOCUMENTS_READ,
    ),
    validateRequest({ params: idParamSchema }),
    async (req, res, next) => {
      try {
        const doc = await DocumentModel.findById(req.params.id);
        if (!doc) {
          throw new AppError(404, 'DOCUMENT_NOT_FOUND', 'Document not found');
        }
        const fileObj = await storage.readPrivateObject(doc.storageKey);
        const safeFilename = doc.originalFilename.replace(/[^a-zA-Z0-9._-]+/g, '_');

        res.setHeader('Content-Type', doc.mimeType || fileObj.contentType);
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
