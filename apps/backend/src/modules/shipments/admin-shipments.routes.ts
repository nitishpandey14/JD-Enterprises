import { Router, type Request } from 'express';
import { z } from 'zod';
import { PERMISSIONS } from '@jd/shared';
import { UserModel } from '@jd/database';
import {
  documentChecklistUpdateSchema,
  documentQuerySchema,
  exportChecklistConfigUpdateSchema,
  exportDocumentUploadSchema,
  objectIdSchema,
  shipmentChecklistItemUpdateSchema,
  shipmentCreateSchema,
  shipmentMilestoneSchema,
  shipmentNoteSchema,
  shipmentPdfGenerateSchema,
  shipmentQuerySchema,
  shipmentStatusSchema,
  shipmentUpdateSchema,
} from '@jd/validators';
import type { AppEnv } from '../../config/env.js';
import { authenticate } from '../../middleware/auth.js';
import {
  requireAnyPermission,
  requireMfaComplete,
  requirePermissions,
} from '../../middleware/authorize.js';
import { uploadSingleDocument } from '../../middleware/upload.js';
import { validateRequest } from '../../middleware/validate.js';
import { recordAuditEvent } from '../../services/audit.service.js';
import type { EmailService } from '../../services/email.service.js';
import { createStorageService } from '../../services/storage.service.js';
import type { CrmActor } from '../crm/crm.service.js';
import { ShipmentService } from './shipment.service.js';

const idParamSchema = z.object({ id: objectIdSchema });
const checklistItemParamsSchema = z.object({
  id: objectIdSchema,
  itemCode: z.string().trim().min(1).max(60),
});
const pdfGenParamsSchema = z.object({
  id: objectIdSchema,
  docType: z.enum(['commercial_invoice', 'packing_list', 'shipping_instructions']),
});

function actorFromReq(req: Request): CrmActor {
  const withName = req as Request & { actorFullName?: string };
  return {
    userId: req.auth?.userId ?? null,
    email: req.auth?.email ?? null,
    fullName: withName.actorFullName ?? req.auth?.email ?? null,
  };
}

export function createAdminShipmentsRouter(
  env: AppEnv,
  emailService: EmailService,
): Router {
  const router = Router();
  const storage = createStorageService(env);
  const service = new ShipmentService(env, emailService, storage);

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
  // SHIPMENT DASHBOARD, EXPORT & CRUD
  // =========================================================================
  router.get(
    '/shipments/dashboard',
    requireAnyPermission(PERMISSIONS.SHIPMENTS_READ, PERMISSIONS.REPORTS_READ),
    async (req, res, next) => {
      try {
        const kpis = await service.getDashboardKpis();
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
    '/shipments/export',
    requirePermissions(PERMISSIONS.SHIPMENTS_READ),
    validateRequest({ query: shipmentQuerySchema }),
    async (req, res, next) => {
      try {
        const query = req.query as unknown as z.infer<typeof shipmentQuerySchema>;
        const csv = await service.exportShipmentsCsv(query);
        await recordAuditEvent({
          req,
          action: 'shipment.export',
          resourceType: 'shipment',
          changes: { format: 'csv', statusFilter: query.status },
        });
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader(
          'Content-Disposition',
          'attachment; filename="jd-enterprises-shipments.csv"',
        );
        res.setHeader('Cache-Control', 'private, no-store');
        res.status(200).send(csv);
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/shipments',
    requirePermissions(PERMISSIONS.SHIPMENTS_READ),
    validateRequest({ query: shipmentQuerySchema }),
    async (req, res, next) => {
      try {
        const query = req.query as unknown as z.infer<typeof shipmentQuerySchema>;
        const result = await service.listShipments(query);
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
    '/shipments',
    requirePermissions(PERMISSIONS.SHIPMENTS_WRITE),
    validateRequest({ body: shipmentCreateSchema }),
    async (req, res, next) => {
      try {
        const created = await service.createShipment(req.body, actorFromReq(req));
        await recordAuditEvent({
          req,
          action: 'shipment.create',
          resourceType: 'shipment',
          resourceId: created.id,
          changes: {
            shipmentNumber: created.shipmentNumber,
            orderNumber: created.order.orderNumber,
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
    '/shipments/:id',
    requirePermissions(PERMISSIONS.SHIPMENTS_READ),
    validateRequest({ params: idParamSchema }),
    async (req, res, next) => {
      try {
        const shipment = await service.getShipmentById(String(req.params.id));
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

  router.patch(
    '/shipments/:id',
    requirePermissions(PERMISSIONS.SHIPMENTS_WRITE),
    validateRequest({ params: idParamSchema, body: shipmentUpdateSchema }),
    async (req, res, next) => {
      try {
        const updated = await service.updateShipment(
          String(req.params.id),
          req.body,
          actorFromReq(req),
        );
        await recordAuditEvent({
          req,
          action: 'shipment.update',
          resourceType: 'shipment',
          resourceId: updated.id,
          changes: { shipmentNumber: updated.shipmentNumber },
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
    '/shipments/:id/status',
    requirePermissions(PERMISSIONS.SHIPMENTS_WRITE),
    validateRequest({ params: idParamSchema, body: shipmentStatusSchema }),
    async (req, res, next) => {
      try {
        const updated = await service.updateShipmentStatus(
          String(req.params.id),
          req.body,
          actorFromReq(req),
        );
        await recordAuditEvent({
          req,
          action: 'shipment.status_change',
          resourceType: 'shipment',
          resourceId: updated.id,
          changes: { status: updated.status },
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
    '/shipments/:id/milestones',
    requirePermissions(PERMISSIONS.SHIPMENTS_WRITE),
    validateRequest({ params: idParamSchema, body: shipmentMilestoneSchema }),
    async (req, res, next) => {
      try {
        const updated = await service.addShipmentMilestone(
          String(req.params.id),
          req.body,
          actorFromReq(req),
        );
        await recordAuditEvent({
          req,
          action: 'shipment.milestone',
          resourceType: 'shipment',
          resourceId: updated.id,
          changes: { code: req.body.code, title: req.body.title },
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
    '/shipments/:id/notes',
    requirePermissions(PERMISSIONS.SHIPMENTS_WRITE),
    validateRequest({ params: idParamSchema, body: shipmentNoteSchema }),
    async (req, res, next) => {
      try {
        const updated = await service.addShipmentNote(
          String(req.params.id),
          req.body,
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

  router.patch(
    '/shipments/:id/checklist/:itemCode',
    requireAnyPermission(PERMISSIONS.DOCUMENTS_WRITE, PERMISSIONS.SHIPMENTS_WRITE),
    validateRequest({ params: checklistItemParamsSchema, body: shipmentChecklistItemUpdateSchema }),
    async (req, res, next) => {
      try {
        const updated = await service.updateShipmentChecklistItem(
          String(req.params.id),
          String(req.params.itemCode),
          req.body,
          actorFromReq(req),
        );
        await recordAuditEvent({
          req,
          action: 'shipment.checklist.update',
          resourceType: 'shipment',
          resourceId: updated.id,
          changes: { itemCode: req.params.itemCode, status: req.body.status },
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
    '/shipments/:id/pdfs/:docType',
    requireAnyPermission(PERMISSIONS.DOCUMENTS_WRITE, PERMISSIONS.SHIPMENTS_WRITE),
    validateRequest({ params: pdfGenParamsSchema, body: shipmentPdfGenerateSchema }),
    async (req, res, next) => {
      try {
        const docType = req.params.docType as
          | 'commercial_invoice'
          | 'packing_list'
          | 'shipping_instructions';
        const result = await service.generateShipmentPdf(
          String(req.params.id),
          docType,
          req.body,
          actorFromReq(req),
        );
        await recordAuditEvent({
          req,
          action: `shipment.pdf.${docType}`,
          resourceType: 'document',
          resourceId: result.documentId,
          changes: {
            shipmentNumber: result.shipment.shipmentNumber,
            documentNumber: result.documentNumber,
            filename: result.filename,
          },
        });
        res.status(201).json({
          success: true,
          data: {
            shipment: result.shipment,
            documentId: result.documentId,
            documentNumber: result.documentNumber,
            filename: result.filename,
            sizeBytes: result.buffer.length,
          },
          meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  // =========================================================================
  // EXPORT DOCUMENTATION REPOSITORY & CONFIGURABLE CHECKLIST
  // =========================================================================
  router.get(
    '/documents/checklist-config',
    requireAnyPermission(PERMISSIONS.DOCUMENTS_READ, PERMISSIONS.SHIPMENTS_READ),
    async (req, res, next) => {
      try {
        const cfg = await service.getExportChecklistConfig();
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
    '/documents/checklist-config',
    requirePermissions(PERMISSIONS.DOCUMENTS_WRITE),
    validateRequest({ body: exportChecklistConfigUpdateSchema }),
    async (req, res, next) => {
      try {
        const cfg = await service.updateExportChecklistConfig(req.body, actorFromReq(req));
        await recordAuditEvent({
          req,
          action: 'documents.checklist_config.update',
          resourceType: 'cms_site_settings',
          changes: { itemsCount: cfg.items.length },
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
    '/documents',
    requirePermissions(PERMISSIONS.DOCUMENTS_READ),
    validateRequest({ query: documentQuerySchema }),
    async (req, res, next) => {
      try {
        const query = req.query as unknown as z.infer<typeof documentQuerySchema>;
        const result = await service.listDocuments(query);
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
    '/documents/upload',
    requirePermissions(PERMISSIONS.DOCUMENTS_WRITE),
    uploadSingleDocument('file'),
    async (req, res, next) => {
      try {
        const parsed = exportDocumentUploadSchema.parse(req.body ?? {});
        const created = await service.uploadExportDocument(req.file!, parsed, actorFromReq(req));
        await recordAuditEvent({
          req,
          action: 'document.upload',
          resourceType: 'document',
          resourceId: created.id,
          changes: {
            title: created.title,
            category: created.category,
            visibility: created.visibility,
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

  router.patch(
    '/documents/:id/checklist',
    requirePermissions(PERMISSIONS.DOCUMENTS_WRITE),
    validateRequest({ params: idParamSchema, body: documentChecklistUpdateSchema }),
    async (req, res, next) => {
      try {
        const updated = await service.updateDocumentChecklist(
          String(req.params.id),
          req.body,
          actorFromReq(req),
        );
        await recordAuditEvent({
          req,
          action: 'document.checklist_update',
          resourceType: 'document',
          resourceId: updated.id,
          changes: {
            checklistStatus: updated.checklistStatus,
            visibility: updated.visibility,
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

  router.get(
    '/documents/:id/download',
    requirePermissions(PERMISSIONS.DOCUMENTS_READ),
    validateRequest({ params: idParamSchema }),
    async (req, res, next) => {
      try {
        const fileObj = await service.downloadPrivateDocument(String(req.params.id));
        const safeFilename = fileObj.filename.replace(/[^a-zA-Z0-9._-]+/g, '_');
        await recordAuditEvent({
          req,
          action: 'document.download',
          resourceType: 'document',
          resourceId: String(req.params.id),
          changes: { filename: safeFilename },
        });
        res.setHeader('Content-Type', fileObj.mimeType);
        res.setHeader('Content-Disposition', `attachment; filename="${safeFilename}"`);
        res.setHeader('Cache-Control', 'private, no-store');
        res.status(200).send(fileObj.buffer);
      } catch (err) {
        next(err);
      }
    },
  );

  router.delete(
    '/documents/:id',
    requirePermissions(PERMISSIONS.DOCUMENTS_DELETE),
    validateRequest({ params: idParamSchema }),
    async (req, res, next) => {
      try {
        const result = await service.deleteDocument(String(req.params.id), actorFromReq(req));
        await recordAuditEvent({
          req,
          action: 'document.delete',
          resourceType: 'document',
          resourceId: result.id,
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

  return router;
}
