import { Router, type Request } from 'express';
import { z } from 'zod';
import { PERMISSIONS } from '@jd/shared';
import { UserModel } from '@jd/database';
import {
  goodsReceiptCreateSchema,
  goodsReceiptInspectSchema,
  inventoryQuerySchema,
  objectIdSchema,
  procurementRequestApproveSchema,
  procurementRequestCreateSchema,
  procurementRequestQuerySchema,
  purchaseOrderApproveSchema,
  purchaseOrderCreateSchema,
  purchaseOrderFromQuoteSchema,
  purchaseOrderQuerySchema,
  purchaseOrderReviseSchema,
  purchaseOrderStatusSchema,
  supplierCreateSchema,
  supplierDocUploadSchema,
  supplierNoteSchema,
  supplierPaymentRecordSchema,
  supplierProductCreateSchema,
  supplierProductUpdateSchema,
  supplierQuerySchema,
  supplierQuotationCreateSchema,
  supplierQuotationStatusSchema,
  supplierUpdateSchema,
  supplierVerificationSchema,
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
import { createStorageService } from '../../services/storage.service.js';
import type { CrmActor } from '../crm/crm.service.js';
import { ProcurementService } from './procurement.service.js';
import { SuppliersService } from './suppliers.service.js';

const idParamSchema = z.object({ id: objectIdSchema });
const quoteIdParamSchema = z.object({ quotationId: objectIdSchema });
const supplierItemParamsSchema = z.object({ id: objectIdSchema, itemId: objectIdSchema });
const supplierDocParamsSchema = z.object({ id: objectIdSchema, docId: objectIdSchema });
const poPaymentParamsSchema = z.object({ id: objectIdSchema, paymentId: objectIdSchema });

const compareQuotesQuerySchema = z.object({
  procurementRequestId: objectIdSchema.optional(),
  ids: z.string().optional(),
});

function actorFromReq(req: Request): CrmActor {
  const withName = req as Request & { actorFullName?: string };
  return {
    userId: req.auth?.userId ?? null,
    email: req.auth?.email ?? null,
    fullName: withName.actorFullName ?? req.auth?.email ?? null,
  };
}

export function createAdminProcurementRouter(env: AppEnv): Router {
  const router = Router();
  const storage = createStorageService(env);
  const suppliersService = new SuppliersService(storage);
  const procurementService = new ProcurementService(storage);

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
  // SUPPLIERS & SUPPLIER PRODUCT CATALOGUE
  // =========================================================================
  router.get(
    '/suppliers',
    requirePermissions(PERMISSIONS.SUPPLIERS_READ),
    validateRequest({ query: supplierQuerySchema }),
    async (req, res, next) => {
      try {
        const query = req.query as unknown as z.infer<typeof supplierQuerySchema>;
        const result = await suppliersService.listSuppliers(query);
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
    '/suppliers',
    requirePermissions(PERMISSIONS.SUPPLIERS_WRITE),
    validateRequest({ body: supplierCreateSchema }),
    async (req, res, next) => {
      try {
        const created = await suppliersService.createSupplier(req.body, actorFromReq(req));
        await recordAuditEvent({
          req,
          action: 'supplier.create',
          resourceType: 'supplier',
          resourceId: created.id,
          changes: { supplierCode: created.supplierCode, companyName: created.companyName },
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
    '/suppliers/:id',
    requirePermissions(PERMISSIONS.SUPPLIERS_READ),
    validateRequest({ params: idParamSchema }),
    async (req, res, next) => {
      try {
        const sup = await suppliersService.getSupplierById(String(req.params.id));
        res.status(200).json({
          success: true,
          data: sup,
          meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch(
    '/suppliers/:id',
    requirePermissions(PERMISSIONS.SUPPLIERS_WRITE),
    validateRequest({ params: idParamSchema, body: supplierUpdateSchema }),
    async (req, res, next) => {
      try {
        const updated = await suppliersService.updateSupplier(
          String(req.params.id),
          req.body,
          actorFromReq(req),
        );
        await recordAuditEvent({
          req,
          action: 'supplier.update',
          resourceType: 'supplier',
          resourceId: updated.id,
          changes: { companyName: updated.companyName },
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
    '/suppliers/:id/verify',
    requirePermissions(PERMISSIONS.SUPPLIERS_VERIFY),
    validateRequest({ params: idParamSchema, body: supplierVerificationSchema }),
    async (req, res, next) => {
      try {
        const updated = await suppliersService.verifySupplier(
          String(req.params.id),
          req.body,
          actorFromReq(req),
        );
        await recordAuditEvent({
          req,
          action: 'supplier.verify',
          resourceType: 'supplier',
          resourceId: updated.id,
          changes: { verifiedStatus: updated.verifiedStatus },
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
    '/suppliers/:id/notes',
    requirePermissions(PERMISSIONS.SUPPLIERS_WRITE),
    validateRequest({ params: idParamSchema, body: supplierNoteSchema }),
    async (req, res, next) => {
      try {
        const updated = await suppliersService.addSupplierNote(
          String(req.params.id),
          req.body.note,
          actorFromReq(req),
        );
        await recordAuditEvent({
          req,
          action: 'supplier.note.add',
          resourceType: 'supplier',
          resourceId: updated.id,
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
    '/suppliers/:id/products',
    requirePermissions(PERMISSIONS.SUPPLIERS_WRITE),
    validateRequest({ params: idParamSchema, body: supplierProductCreateSchema }),
    async (req, res, next) => {
      try {
        const product = await suppliersService.addSupplierProduct(
          String(req.params.id),
          req.body,
          actorFromReq(req),
        );
        await recordAuditEvent({
          req,
          action: 'supplier.product.add',
          resourceType: 'supplier_product',
          resourceId: product.id,
          changes: { supplierId: product.supplierId, productName: product.productName },
        });
        res.status(201).json({
          success: true,
          data: product,
          meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch(
    '/suppliers/:id/products/:itemId',
    requirePermissions(PERMISSIONS.SUPPLIERS_WRITE),
    validateRequest({ params: supplierItemParamsSchema, body: supplierProductUpdateSchema }),
    async (req, res, next) => {
      try {
        const updated = await suppliersService.updateSupplierProduct(
          String(req.params.id),
          String(req.params.itemId),
          req.body,
        );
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
    '/suppliers/:id/products/:itemId',
    requirePermissions(PERMISSIONS.SUPPLIERS_WRITE),
    validateRequest({ params: supplierItemParamsSchema }),
    async (req, res, next) => {
      try {
        await suppliersService.deleteSupplierProduct(
          String(req.params.id),
          String(req.params.itemId),
        );
        res.status(200).json({
          success: true,
          data: { deleted: true },
          meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/supplier-products',
    requirePermissions(PERMISSIONS.SUPPLIERS_READ),
    async (req, res, next) => {
      try {
        const category = typeof req.query.category === 'string' ? req.query.category : undefined;
        const supplierId = typeof req.query.supplierId === 'string' ? req.query.supplierId : undefined;
        const list = await suppliersService.listAllSupplierProducts({ category, supplierId });
        res.status(200).json({
          success: true,
          data: list,
          meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/suppliers/:id/documents',
    requireAnyPermission(PERMISSIONS.SUPPLIERS_WRITE, PERMISSIONS.DOCUMENTS_WRITE),
    validateRequest({ params: idParamSchema }),
    uploadSingleDocument('file'),
    async (req, res, next) => {
      try {
        if (!req.file) throw new AppError(400, 'FILE_REQUIRED', 'Document file is required');
        const parsed = supplierDocUploadSchema.safeParse(req.body ?? {});
        if (!parsed.success) {
          throw new AppError(
            400,
            'VALIDATION_ERROR',
            parsed.error.issues[0]?.message ?? 'Invalid document metadata',
          );
        }
        const cat =
          parsed.data.category === 'supplier_compliance' ||
          parsed.data.category === 'quality_report' ||
          parsed.data.category === 'supplier_quote' ||
          parsed.data.category === 'purchase_order' ||
          parsed.data.category === 'compliance'
            ? parsed.data.category
            : 'other';

        const updated = await suppliersService.uploadSupplierDocument({
          supplierId: String(req.params.id),
          title: parsed.data.title,
          category: cat,
          file: req.file,
          actor: actorFromReq(req),
        });
        await recordAuditEvent({
          req,
          action: 'supplier.document.upload',
          resourceType: 'supplier',
          resourceId: updated.id,
          changes: { title: parsed.data.title },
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
    '/suppliers/:id/documents/:docId/download',
    requireAnyPermission(PERMISSIONS.SUPPLIERS_READ, PERMISSIONS.DOCUMENTS_READ),
    validateRequest({ params: supplierDocParamsSchema }),
    async (req, res, next) => {
      try {
        const result = await suppliersService.downloadSupplierDocument(
          String(req.params.id),
          String(req.params.docId),
        );
        const safeName = result.filename.replace(/[^a-zA-Z0-9._-]+/g, '_');
        res.setHeader('Content-Type', result.mimeType);
        res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
        res.setHeader('Cache-Control', 'private, no-store');
        res.status(200).send(result.buffer);
      } catch (err) {
        next(err);
      }
    },
  );

  // =========================================================================
  // PROCUREMENT DASHBOARD, REQUESTS & SUPPLIER QUOTATIONS
  // =========================================================================
  router.get(
    '/procurement/dashboard',
    requireAnyPermission(
      PERMISSIONS.PROCUREMENTS_READ,
      PERMISSIONS.SUPPLIERS_READ,
      PERMISSIONS.REPORTS_READ,
    ),
    async (req, res, next) => {
      try {
        const kpis = await procurementService.getDashboardKpis();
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
    '/procurement/requests',
    requirePermissions(PERMISSIONS.PROCUREMENTS_READ),
    validateRequest({ query: procurementRequestQuerySchema }),
    async (req, res, next) => {
      try {
        const query = req.query as unknown as z.infer<typeof procurementRequestQuerySchema>;
        const result = await procurementService.listProcurementRequests(query);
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
    '/procurement/requests',
    requirePermissions(PERMISSIONS.PROCUREMENTS_WRITE),
    validateRequest({ body: procurementRequestCreateSchema }),
    async (req, res, next) => {
      try {
        const created = await procurementService.createProcurementRequest(
          req.body,
          actorFromReq(req),
        );
        await recordAuditEvent({
          req,
          action: 'procurement.request.create',
          resourceType: 'procurement_request',
          resourceId: created.id,
          changes: { requestNumber: created.requestNumber },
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
    '/procurement/requests/:id',
    requirePermissions(PERMISSIONS.PROCUREMENTS_READ),
    validateRequest({ params: idParamSchema }),
    async (req, res, next) => {
      try {
        const pr = await procurementService.getProcurementRequestById(String(req.params.id));
        res.status(200).json({
          success: true,
          data: pr,
          meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/procurement/requests/:id/approve',
    requirePermissions(PERMISSIONS.PROCUREMENTS_APPROVE),
    validateRequest({ params: idParamSchema, body: procurementRequestApproveSchema }),
    async (req, res, next) => {
      try {
        const updated = await procurementService.approveProcurementRequest(
          String(req.params.id),
          req.body,
          actorFromReq(req),
        );
        await recordAuditEvent({
          req,
          action: 'procurement.request.approve',
          resourceType: 'procurement_request',
          resourceId: updated.id,
          changes: { decision: req.body.decision },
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
    '/procurement/quotations',
    requirePermissions(PERMISSIONS.PROCUREMENTS_READ),
    async (req, res, next) => {
      try {
        const procurementRequestId =
          typeof req.query.procurementRequestId === 'string'
            ? req.query.procurementRequestId
            : undefined;
        const supplierId =
          typeof req.query.supplierId === 'string' ? req.query.supplierId : undefined;
        const list = await procurementService.listSupplierQuotations({
          procurementRequestId,
          supplierId,
        });
        res.status(200).json({
          success: true,
          data: list,
          meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/procurement/quotations',
    requirePermissions(PERMISSIONS.PROCUREMENTS_WRITE),
    validateRequest({ body: supplierQuotationCreateSchema }),
    async (req, res, next) => {
      try {
        const created = await procurementService.recordSupplierQuotation(
          req.body,
          actorFromReq(req),
        );
        await recordAuditEvent({
          req,
          action: 'procurement.supplier_quotation.create',
          resourceType: 'supplier_quotation',
          resourceId: created.id,
          changes: {
            quoteNumber: created.quoteNumber,
            supplierId: created.supplier.id,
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
    '/procurement/quotations/compare',
    requirePermissions(PERMISSIONS.PROCUREMENTS_READ),
    validateRequest({ query: compareQuotesQuerySchema }),
    async (req, res, next) => {
      try {
        const q = req.query as unknown as z.infer<typeof compareQuotesQuerySchema>;
        const quotationIds = q.ids
          ? q.ids
              .split(',')
              .map((s) => s.trim())
              .filter((s) => /^[0-9a-fA-F]{24}$/.test(s))
          : undefined;
        const comparison = await procurementService.compareSupplierQuotations({
          procurementRequestId: q.procurementRequestId,
          quotationIds,
        });
        res.status(200).json({
          success: true,
          data: comparison,
          meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch(
    '/procurement/quotations/:id/status',
    requirePermissions(PERMISSIONS.PROCUREMENTS_WRITE),
    validateRequest({ params: idParamSchema, body: supplierQuotationStatusSchema }),
    async (req, res, next) => {
      try {
        const updated = await procurementService.updateSupplierQuotationStatus(
          String(req.params.id),
          req.body.status,
        );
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

  // =========================================================================
  // PURCHASE ORDERS, APPROVALS, REVISIONS, PO PDF & SUPPLIER PAYMENTS
  // =========================================================================
  router.get(
    '/procurement/purchase-orders',
    requirePermissions(PERMISSIONS.PROCUREMENTS_READ),
    validateRequest({ query: purchaseOrderQuerySchema }),
    async (req, res, next) => {
      try {
        const query = req.query as unknown as z.infer<typeof purchaseOrderQuerySchema>;
        const result = await procurementService.listPurchaseOrders(query);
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
    '/procurement/purchase-orders',
    requirePermissions(PERMISSIONS.PROCUREMENTS_WRITE),
    validateRequest({ body: purchaseOrderCreateSchema }),
    async (req, res, next) => {
      try {
        const created = await procurementService.createPurchaseOrder(req.body, actorFromReq(req));
        await recordAuditEvent({
          req,
          action: 'procurement.po.create',
          resourceType: 'purchase_order',
          resourceId: created.id,
          changes: { poNumber: created.poNumber, totalAmount: created.totalAmount },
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
    '/procurement/purchase-orders/from-quotation/:quotationId',
    requirePermissions(PERMISSIONS.PROCUREMENTS_WRITE),
    validateRequest({ params: quoteIdParamSchema, body: purchaseOrderFromQuoteSchema }),
    async (req, res, next) => {
      try {
        const created = await procurementService.createPoFromSupplierQuotation(
          String(req.params.quotationId),
          req.body,
          actorFromReq(req),
        );
        await recordAuditEvent({
          req,
          action: 'procurement.po.create_from_quote',
          resourceType: 'purchase_order',
          resourceId: created.id,
          changes: {
            poNumber: created.poNumber,
            supplierQuotationId: String(req.params.quotationId),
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
    '/procurement/purchase-orders/:id',
    requirePermissions(PERMISSIONS.PROCUREMENTS_READ),
    validateRequest({ params: idParamSchema }),
    async (req, res, next) => {
      try {
        const po = await procurementService.getPurchaseOrderById(String(req.params.id));
        res.status(200).json({
          success: true,
          data: po,
          meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/procurement/purchase-orders/:id/revise',
    requirePermissions(PERMISSIONS.PROCUREMENTS_WRITE),
    validateRequest({ params: idParamSchema, body: purchaseOrderReviseSchema }),
    async (req, res, next) => {
      try {
        const updated = await procurementService.revisePurchaseOrder(
          String(req.params.id),
          req.body,
          actorFromReq(req),
        );
        await recordAuditEvent({
          req,
          action: 'procurement.po.revise',
          resourceType: 'purchase_order',
          resourceId: updated.id,
          changes: { poNumber: updated.poNumber, revisionNumber: updated.revisionNumber },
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
    '/procurement/purchase-orders/:id/submit-approval',
    requirePermissions(PERMISSIONS.PROCUREMENTS_WRITE),
    validateRequest({ params: idParamSchema }),
    async (req, res, next) => {
      try {
        const updated = await procurementService.submitPoForApproval(
          String(req.params.id),
          actorFromReq(req),
        );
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
    '/procurement/purchase-orders/:id/approve',
    requirePermissions(PERMISSIONS.PROCUREMENTS_APPROVE),
    validateRequest({ params: idParamSchema, body: purchaseOrderApproveSchema }),
    async (req, res, next) => {
      try {
        const updated = await procurementService.approvePurchaseOrder(
          String(req.params.id),
          req.body,
          actorFromReq(req),
        );
        await recordAuditEvent({
          req,
          action: 'procurement.po.approve',
          resourceType: 'purchase_order',
          resourceId: updated.id,
          changes: { poNumber: updated.poNumber, decision: req.body.decision, status: updated.status },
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
    '/procurement/purchase-orders/:id/status',
    requirePermissions(PERMISSIONS.PROCUREMENTS_WRITE),
    validateRequest({ params: idParamSchema, body: purchaseOrderStatusSchema }),
    async (req, res, next) => {
      try {
        const updated = await procurementService.updatePurchaseOrderStatus(
          String(req.params.id),
          req.body,
          actorFromReq(req),
        );
        await recordAuditEvent({
          req,
          action: 'procurement.po.status',
          resourceType: 'purchase_order',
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
    '/procurement/purchase-orders/:id/generate-pdf',
    requirePermissions(PERMISSIONS.PROCUREMENTS_WRITE),
    validateRequest({ params: idParamSchema }),
    async (req, res, next) => {
      try {
        const result = await procurementService.generatePurchaseOrderPdf(
          String(req.params.id),
          actorFromReq(req),
        );
        await recordAuditEvent({
          req,
          action: 'procurement.po.pdf.generate',
          resourceType: 'purchase_order',
          resourceId: result.po.id,
          changes: { filename: result.filename, documentId: result.documentId },
        });
        res.status(200).json({
          success: true,
          data: {
            po: result.po,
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
    '/procurement/purchase-orders/:id/pdf',
    requirePermissions(PERMISSIONS.PROCUREMENTS_READ),
    validateRequest({ params: idParamSchema }),
    async (req, res, next) => {
      try {
        const result = await procurementService.downloadPurchaseOrderPdf(
          String(req.params.id),
          actorFromReq(req),
        );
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
    '/procurement/purchase-orders/:id/payments',
    requireAnyPermission(PERMISSIONS.PAYMENTS_WRITE, PERMISSIONS.FINANCE_WRITE),
    validateRequest({ params: idParamSchema, body: supplierPaymentRecordSchema }),
    async (req, res, next) => {
      try {
        const updated = await procurementService.recordPoPayment(
          String(req.params.id),
          req.body,
          actorFromReq(req),
        );
        await recordAuditEvent({
          req,
          action: 'procurement.po.payment.record',
          resourceType: 'purchase_order',
          resourceId: updated.id,
          changes: {
            poNumber: updated.poNumber,
            type: req.body.type,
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
    '/procurement/purchase-orders/:id/payments/:paymentId/verify',
    requireAnyPermission(PERMISSIONS.PAYMENTS_WRITE, PERMISSIONS.FINANCE_WRITE),
    validateRequest({ params: poPaymentParamsSchema }),
    async (req, res, next) => {
      try {
        const updated = await procurementService.verifyPoPayment(
          String(req.params.id),
          String(req.params.paymentId),
          actorFromReq(req),
        );
        await recordAuditEvent({
          req,
          action: 'procurement.po.payment.verify',
          resourceType: 'purchase_order',
          resourceId: updated.id,
          changes: { paymentId: String(req.params.paymentId), paymentStatus: updated.paymentStatus },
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

  // =========================================================================
  // GOODS RECEIVING, QC INSPECTION & INVENTORY
  // =========================================================================
  router.get(
    '/procurement/goods-receipts',
    requireAnyPermission(PERMISSIONS.PROCUREMENTS_READ, PERMISSIONS.INVENTORY_READ),
    async (req, res, next) => {
      try {
        const purchaseOrderId =
          typeof req.query.purchaseOrderId === 'string' ? req.query.purchaseOrderId : undefined;
        const list = await procurementService.listGoodsReceipts({ purchaseOrderId });
        res.status(200).json({
          success: true,
          data: list,
          meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/procurement/purchase-orders/:id/goods-receipts',
    requireAnyPermission(PERMISSIONS.PROCUREMENTS_WRITE, PERMISSIONS.INVENTORY_WRITE),
    validateRequest({ params: idParamSchema, body: goodsReceiptCreateSchema }),
    async (req, res, next) => {
      try {
        const created = await procurementService.createGoodsReceipt(
          String(req.params.id),
          req.body,
          actorFromReq(req),
        );
        await recordAuditEvent({
          req,
          action: 'procurement.grn.create',
          resourceType: 'goods_receipt',
          resourceId: created.id,
          changes: { grnNumber: created.grnNumber, poId: String(req.params.id) },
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
    '/procurement/goods-receipts/:id',
    requireAnyPermission(PERMISSIONS.PROCUREMENTS_READ, PERMISSIONS.INVENTORY_READ),
    validateRequest({ params: idParamSchema }),
    async (req, res, next) => {
      try {
        const grn = await procurementService.getGoodsReceiptById(String(req.params.id));
        res.status(200).json({
          success: true,
          data: grn,
          meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/procurement/goods-receipts/:id/inspect',
    requireAnyPermission(PERMISSIONS.PROCUREMENTS_WRITE, PERMISSIONS.INVENTORY_WRITE),
    validateRequest({ params: idParamSchema, body: goodsReceiptInspectSchema }),
    async (req, res, next) => {
      try {
        const result = await procurementService.inspectGoodsReceipt(
          String(req.params.id),
          req.body,
          actorFromReq(req),
        );
        await recordAuditEvent({
          req,
          action: 'procurement.grn.inspect',
          resourceType: 'goods_receipt',
          resourceId: result.grn.id,
          changes: {
            grnNumber: result.grn.grnNumber,
            overallResult: result.grn.qualityInspection.overallResult,
            inventoryCreatedCount: result.inventoryCreatedCount,
          },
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
    '/procurement/inventory',
    requireAnyPermission(PERMISSIONS.INVENTORY_READ, PERMISSIONS.PROCUREMENTS_READ),
    validateRequest({ query: inventoryQuerySchema }),
    async (req, res, next) => {
      try {
        const query = req.query as unknown as z.infer<typeof inventoryQuerySchema>;
        const result = await procurementService.listInventory(query);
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

  return router;
}
