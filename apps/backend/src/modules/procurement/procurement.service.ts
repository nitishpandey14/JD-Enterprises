import crypto from 'node:crypto';
import type {
  CurrencyCode,
  GoodsReceiptDto,
  InventoryItemDto,
  PaymentStatus,
  ProcurementDashboardKpis,
  ProcurementRequestDto,
  PurchaseOrderDto,
  PurchaseOrderStatus,
  SupplierQuotationComparisonDto,
  SupplierQuotationDto,
  SupplierQuotationStatus,
  SupplierVerifiedStatus,
} from '@jd/shared';
import {
  DocumentModel,
  GoodsReceiptModel,
  InventoryItemModel,
  OrderModel,
  PaymentModel,
  ProcurementRequestModel,
  PurchaseOrderModel,
  SupplierModel,
  SupplierQuotationModel,
  type GoodsReceiptDocument,
  type InventoryItemDocument,
  type PaymentDocument,
  type ProcurementRequestDocument,
  type PurchaseOrderDocument,
  type SupplierQuotationDocument,
} from '@jd/database';
import type {
  GoodsReceiptCreateInput,
  GoodsReceiptInspectInput,
  InventoryQueryInput,
  ProcurementRequestApproveInput,
  ProcurementRequestCreateInput,
  ProcurementRequestQueryInput,
  PurchaseOrderApproveInput,
  PurchaseOrderCreateInput,
  PurchaseOrderFromQuoteInput,
  PurchaseOrderQueryInput,
  PurchaseOrderReviseInput,
  PurchaseOrderStatusInput,
  SupplierPaymentRecordInput,
  SupplierQuotationCreateInput,
} from '@jd/validators';
import { AppError } from '../../middleware/errorHandler.js';
import { PurchaseOrderPdfService } from '../../services/purchase-order-pdf.service.js';
import type { StorageService } from '../../services/storage.service.js';
import {
  calculateQuotationTotals,
  formatCurrencyAmount,
  roundCurrency,
} from '../../utils/quotation-calculator.js';
import type { CrmActor } from '../crm/crm.service.js';

function mapPrDto(
  doc: ProcurementRequestDocument,
  quotationsCount = 0,
): ProcurementRequestDto {
  const orderObj = doc.orderId as unknown as { _id?: unknown; orderNumber?: string } | null;
  const selObj = doc.selectedSupplierId as unknown as {
    _id?: unknown;
    companyName?: string;
    verifiedStatus?: SupplierVerifiedStatus;
  } | null;
  const prefArr = (doc.preferredSupplierIds ?? []) as unknown as Array<{
    _id?: unknown;
    companyName?: string;
  }>;

  return {
    id: String(doc._id),
    requestNumber: doc.requestNumber,
    order:
      orderObj && orderObj.orderNumber
        ? { id: String(orderObj._id), orderNumber: orderObj.orderNumber }
        : null,
    selectedSupplier:
      selObj && selObj.companyName
        ? {
            id: String(selObj._id),
            companyName: selObj.companyName,
            verifiedStatus: selObj.verifiedStatus ?? 'pending',
          }
        : null,
    preferredSuppliers: prefArr
      .filter((s) => Boolean(s && s.companyName))
      .map((s) => ({ id: String(s._id), companyName: s.companyName ?? '' })),
    items: (doc.items ?? []).map((it) => ({
      productId: it.productId ? String(it.productId) : null,
      productName: it.productName,
      grade: it.grade,
      specifications: it.specifications,
      quantity: it.quantity,
      unit: it.unit,
      packagingRequirement: it.packagingRequirement,
    })),
    requiredDate: doc.requiredDate ? doc.requiredDate.toISOString() : null,
    notes: doc.notes,
    status: doc.status,
    approvedByName: doc.approvedByName ?? null,
    approvedAt: doc.approvedAt ? doc.approvedAt.toISOString() : null,
    approvalNote: doc.approvalNote,
    quotationsCount,
    activities: (doc.activities ?? []).map((a, idx) => ({
      id: `pr-act-${String(doc._id)}-${idx}`,
      eventType: a.eventType,
      summary: a.summary,
      actorName: a.actorName ?? null,
      createdAt: a.createdAt ? a.createdAt.toISOString() : new Date().toISOString(),
    })),
    createdAt: ((doc.get('createdAt') as Date | undefined) ?? new Date()).toISOString(),
    updatedAt: ((doc.get('updatedAt') as Date | undefined) ?? new Date()).toISOString(),
  };
}

function mapSqDto(doc: SupplierQuotationDocument): SupplierQuotationDto {
  const supObj = doc.supplierId as unknown as {
    _id?: unknown;
    companyName?: string;
    location?: string;
    state?: string;
    verifiedStatus?: SupplierVerifiedStatus;
  } | null;
  const prObj = doc.procurementRequestId as unknown as {
    _id?: unknown;
    requestNumber?: string;
  } | null;

  return {
    id: String(doc._id),
    quoteNumber: doc.quoteNumber,
    procurementRequest:
      prObj && prObj.requestNumber
        ? { id: String(prObj._id), requestNumber: prObj.requestNumber }
        : null,
    supplier:
      supObj && supObj.companyName
        ? {
            id: String(supObj._id),
            companyName: supObj.companyName,
            location: supObj.location ?? '',
            state: supObj.state ?? '',
            verifiedStatus: supObj.verifiedStatus ?? 'pending',
          }
        : {
            id: String(doc.supplierId),
            companyName: '',
            location: '',
            state: '',
            verifiedStatus: 'pending',
          },
    items: (doc.items ?? []).map((it) => ({
      productId: it.productId ? String(it.productId) : null,
      productName: it.productName,
      grade: it.grade,
      specifications: it.specifications,
      packaging: it.packaging,
      quantity: it.quantity,
      unit: it.unit,
      unitPrice: it.unitPrice,
      lineTotal: it.lineTotal,
    })),
    packagingCharges: doc.packagingCharges ?? 0,
    freightCharges: doc.freightCharges ?? 0,
    otherCharges: (doc.otherCharges ?? []).map((c) => ({ label: c.label, amount: c.amount })),
    subtotal: doc.subtotal ?? 0,
    totalAmount: doc.totalAmount ?? 0,
    currency: doc.currency,
    deliveryTerms: doc.deliveryTerms,
    paymentTerms: doc.paymentTerms,
    validUntil: doc.validUntil.toISOString(),
    notes: doc.notes,
    supportingDocumentIds: (doc.supportingDocumentIds ?? []).map((id) => String(id)),
    status: doc.status,
    createdAt: ((doc.get('createdAt') as Date | undefined) ?? new Date()).toISOString(),
    updatedAt: ((doc.get('updatedAt') as Date | undefined) ?? new Date()).toISOString(),
  };
}

function computePoPaymentStats(poTotal: number, payments: PaymentDocument[]) {
  let verifiedPaid = 0;
  let unverifiedPending = 0;
  let verifiedPaymentCount = 0;

  for (const p of payments) {
    if (p.status === 'cancelled') continue;
    if (p.verified) {
      if (p.type === 'refund') {
        verifiedPaid -= Number(p.paidAmount) || 0;
      } else {
        verifiedPaid += Number(p.paidAmount) || 0;
        verifiedPaymentCount += 1;
      }
    } else if (p.type !== 'refund') {
      unverifiedPending += Number(p.amount) || 0;
    }
  }

  const totalPaid = roundCurrency(Math.max(0, verifiedPaid));
  const outstandingAmount = roundCurrency(Math.max(0, poTotal - totalPaid));
  const paymentStatus: PaymentStatus =
    totalPaid <= 0 ? 'pending' : outstandingAmount <= 0 ? 'paid' : 'partial';

  return {
    totalPoValue: roundCurrency(poTotal),
    totalPaid,
    unverifiedPending: roundCurrency(unverifiedPending),
    outstandingAmount,
    paymentStatus,
    verifiedPaymentCount,
  };
}

function mapPoDto(
  doc: PurchaseOrderDocument,
  payments: PaymentDocument[] = [],
  goodsReceiptsCount = 0,
): PurchaseOrderDto {
  const supObj = doc.supplierId as unknown as {
    _id?: unknown;
    supplierCode?: string;
    companyName?: string;
    location?: string;
    state?: string;
    country?: string;
    email?: string;
    phone?: string;
    verifiedStatus?: SupplierVerifiedStatus;
  } | null;
  const prObj = doc.procurementRequestId as unknown as {
    _id?: unknown;
    requestNumber?: string;
  } | null;
  const sqObj = doc.supplierQuotationId as unknown as {
    _id?: unknown;
    quoteNumber?: string;
  } | null;
  const ordObj = doc.orderId as unknown as {
    _id?: unknown;
    orderNumber?: string;
  } | null;

  const stats =
    payments.length > 0
      ? computePoPaymentStats(doc.totalAmount, payments)
      : {
          totalPoValue: roundCurrency(doc.totalAmount),
          totalPaid: roundCurrency(doc.paymentSummary?.totalPaid ?? 0),
          unverifiedPending: roundCurrency(doc.paymentSummary?.unverifiedPending ?? 0),
          outstandingAmount: roundCurrency(
            doc.paymentSummary?.outstandingAmount ?? doc.totalAmount,
          ),
          paymentStatus: doc.paymentStatus,
          verifiedPaymentCount: doc.paymentSummary?.verifiedPaymentCount ?? 0,
        };

  return {
    id: String(doc._id),
    poNumber: doc.poNumber,
    supplier:
      supObj && supObj.companyName
        ? {
            id: String(supObj._id),
            supplierCode: supObj.supplierCode ?? '',
            companyName: supObj.companyName,
            location: supObj.location ?? '',
            state: supObj.state ?? '',
            country: supObj.country ?? 'India',
            email: supObj.email,
            phone: supObj.phone,
            verifiedStatus: supObj.verifiedStatus ?? 'pending',
          }
        : {
            id: String(doc.supplierId),
            supplierCode: '',
            companyName: '',
            location: '',
            state: '',
            country: 'India',
            verifiedStatus: 'pending',
          },
    procurementRequest:
      prObj && prObj.requestNumber
        ? { id: String(prObj._id), requestNumber: prObj.requestNumber }
        : null,
    supplierQuotation:
      sqObj && sqObj.quoteNumber
        ? { id: String(sqObj._id), quoteNumber: sqObj.quoteNumber }
        : null,
    order:
      ordObj && ordObj.orderNumber
        ? { id: String(ordObj._id), orderNumber: ordObj.orderNumber }
        : null,
    revisionNumber: doc.revisionNumber,
    revisions: (doc.revisions ?? []).map((r) => ({
      revisionNumber: r.revisionNumber,
      revisionNote: r.revisionNote,
      totalAmount: r.totalAmount,
      currency: r.currency,
      expectedDeliveryDate: r.expectedDeliveryDate ? r.expectedDeliveryDate.toISOString() : null,
      revisedByName: r.revisedByName,
      revisedAt: r.revisedAt ? r.revisedAt.toISOString() : new Date().toISOString(),
    })),
    items: (doc.items ?? []).map((it) => ({
      productId: it.productId ? String(it.productId) : null,
      productName: it.productName,
      grade: it.grade,
      specifications: it.specifications,
      packaging: it.packaging,
      quantity: it.quantity,
      unit: it.unit,
      unitPrice: it.unitPrice,
      lineTotal: it.lineTotal,
    })),
    subtotal: doc.subtotal,
    packagingCharges: doc.packagingCharges ?? 0,
    freightCharges: doc.freightCharges ?? 0,
    otherCharges: (doc.otherCharges ?? []).map((c) => ({ label: c.label, amount: c.amount })),
    chargesTotal: doc.chargesTotal ?? 0,
    totalAmount: doc.totalAmount,
    currency: doc.currency,
    deliveryTerms: doc.deliveryTerms,
    paymentTerms: doc.paymentTerms,
    expectedDeliveryDate: doc.expectedDeliveryDate
      ? doc.expectedDeliveryDate.toISOString()
      : null,
    notes: doc.notes,
    approvalStatus: doc.approvalStatus,
    approvedByName: doc.approvedByName ?? null,
    approvedAt: doc.approvedAt ? doc.approvedAt.toISOString() : null,
    approvalNote: doc.approvalNote,
    status: doc.status,
    pdfDocumentId: doc.pdfDocumentId ? String(doc.pdfDocumentId) : null,
    paymentStatus: stats.paymentStatus,
    paymentSummary: stats,
    payments: payments.map((p) => ({
      id: String(p._id),
      invoiceNumber: p.invoiceNumber ?? null,
      type: p.type,
      currency: p.currency,
      amount: p.amount,
      paidAmount: p.paidAmount,
      paidAt: p.paidAt ? p.paidAt.toISOString() : null,
      method: p.method,
      reference: p.reference,
      status: p.status,
      verified: Boolean(p.verified),
      verifiedByName: p.verifiedByName ?? null,
      verifiedAt: p.verifiedAt ? p.verifiedAt.toISOString() : null,
      notes: p.notes,
      createdAt: ((p.get('createdAt') as Date | undefined) ?? new Date()).toISOString(),
    })),
    goodsReceiptsCount,
    statusHistory: (doc.statusHistory ?? []).map((h) => ({
      status: h.status,
      note: h.note,
      changedByName: h.changedByName ?? null,
      changedAt: h.changedAt ? h.changedAt.toISOString() : new Date().toISOString(),
    })),
    activities: (doc.activities ?? []).map((a, idx) => ({
      id: `po-act-${String(doc._id)}-${idx}`,
      eventType: a.eventType,
      summary: a.summary,
      actorName: a.actorName ?? null,
      createdAt: a.createdAt ? a.createdAt.toISOString() : new Date().toISOString(),
    })),
    createdAt: ((doc.get('createdAt') as Date | undefined) ?? new Date()).toISOString(),
    updatedAt: ((doc.get('updatedAt') as Date | undefined) ?? new Date()).toISOString(),
  };
}

function mapGrnDto(doc: GoodsReceiptDocument): GoodsReceiptDto {
  const poObj = doc.purchaseOrderId as unknown as {
    _id?: unknown;
    poNumber?: string;
    status?: PurchaseOrderStatus;
  } | null;
  const supObj = doc.supplierId as unknown as {
    _id?: unknown;
    companyName?: string;
  } | null;

  return {
    id: String(doc._id),
    grnNumber: doc.grnNumber,
    purchaseOrder:
      poObj && poObj.poNumber
        ? {
            id: String(poObj._id),
            poNumber: poObj.poNumber,
            status: poObj.status ?? 'issued',
          }
        : {
            id: String(doc.purchaseOrderId),
            poNumber: '',
            status: 'issued',
          },
    supplier:
      supObj && supObj.companyName
        ? { id: String(supObj._id), companyName: supObj.companyName }
        : { id: String(doc.supplierId), companyName: '' },
    receivedDate: (doc.receivedDate ?? new Date()).toISOString(),
    items: (doc.items ?? []).map((it) => ({
      poItemIndex: it.poItemIndex,
      productId: it.productId ? String(it.productId) : null,
      productName: it.productName,
      grade: it.grade,
      unit: it.unit,
      orderedQuantity: it.orderedQuantity,
      receivedQuantity: it.receivedQuantity,
      acceptedQuantity: it.acceptedQuantity,
      rejectedQuantity: it.rejectedQuantity,
      shortageQuantity: it.shortageQuantity,
      excessQuantity: it.excessQuantity,
      storageLocation: it.storageLocation,
      batchLotRef: it.batchLotRef,
    })),
    qualityInspection: {
      overallResult: doc.qualityInspection?.overallResult ?? 'pending',
      productGradeChecked: doc.qualityInspection?.productGradeChecked,
      moisturePercent: doc.qualityInspection?.moisturePercent ?? null,
      brokenGrainPercent: doc.qualityInspection?.brokenGrainPercent ?? null,
      foreignMatterPercent: doc.qualityInspection?.foreignMatterPercent ?? null,
      packagingCondition: doc.qualityInspection?.packagingCondition,
      customSpecs: (doc.qualityInspection?.customSpecs ?? []).map((s) => ({
        label: s.label,
        observed: s.observed,
        passed: s.passed,
      })),
      inspectorName: doc.qualityInspection?.inspectorName ?? null,
      inspectedAt: doc.qualityInspection?.inspectedAt
        ? doc.qualityInspection.inspectedAt.toISOString()
        : null,
      notes: doc.qualityInspection?.notes,
    },
    inspectionCompleted: Boolean(doc.inspectionCompleted),
    inventoryPosted: Boolean(doc.inventoryPosted),
    attachmentDocumentIds: (doc.attachmentDocumentIds ?? []).map((id) => String(id)),
    notes: doc.notes,
    createdAt: ((doc.get('createdAt') as Date | undefined) ?? new Date()).toISOString(),
    updatedAt: ((doc.get('updatedAt') as Date | undefined) ?? new Date()).toISOString(),
  };
}

function mapInventoryDto(doc: InventoryItemDocument): InventoryItemDto {
  const supObj = doc.supplierId as unknown as { _id?: unknown; companyName?: string } | null;
  const poObj = doc.purchaseOrderId as unknown as { _id?: unknown; poNumber?: string } | null;
  const grnObj = doc.goodsReceiptId as unknown as { _id?: unknown; grnNumber?: string } | null;

  return {
    id: String(doc._id),
    lotCode: doc.lotCode,
    productId: doc.productId ? String(doc.productId) : null,
    productName: doc.productName,
    grade: doc.grade,
    category: doc.category,
    quantityAvailable: doc.quantityAvailable,
    unit: doc.unit,
    storageLocation: doc.storageLocation,
    batchLotRef: doc.batchLotRef,
    receivedDate: (doc.receivedDate ?? new Date()).toISOString(),
    supplier:
      supObj && supObj.companyName
        ? { id: String(supObj._id), companyName: supObj.companyName }
        : { id: String(doc.supplierId), companyName: '' },
    purchaseOrder:
      poObj && poObj.poNumber
        ? { id: String(poObj._id), poNumber: poObj.poNumber }
        : { id: String(doc.purchaseOrderId), poNumber: '' },
    goodsReceipt:
      grnObj && grnObj.grnNumber
        ? { id: String(grnObj._id), grnNumber: grnObj.grnNumber }
        : { id: String(doc.goodsReceiptId), grnNumber: '' },
    qcStatus: doc.qcStatus,
    notes: doc.notes,
    createdAt: ((doc.get('createdAt') as Date | undefined) ?? new Date()).toISOString(),
  };
}

function inferCommodityCategory(name: string): 'rice' | 'soybean' | 'other' {
  const lower = name.toLowerCase();
  if (lower.includes('soy')) return 'soybean';
  if (lower.includes('rice') || lower.includes('basmati') || lower.includes('sella')) return 'rice';
  return 'other';
}

export class ProcurementService {
  private readonly poPdfService: PurchaseOrderPdfService;

  constructor(private readonly storage: StorageService) {
    this.poPdfService = new PurchaseOrderPdfService(storage);
  }

  private async nextSequence(
    model: { findOne: (q: Record<string, unknown>) => { sort: (s: Record<string, -1>) => { select: (f: string) => { lean: () => Promise<Record<string, unknown> | null> } } } },
    field: string,
    codePrefix: string,
  ): Promise<string> {
    const year = new Date().getUTCFullYear();
    const prefix = `${codePrefix}-${year}-`;
    const latest = await model
      .findOne({ [field]: new RegExp(`^${prefix}\\d+$`) })
      .sort({ [field]: -1 })
      .select(field)
      .lean();

    let next = 1;
    const raw = latest?.[field];
    if (typeof raw === 'string') {
      const n = Number.parseInt(raw.replace(prefix, ''), 10);
      if (Number.isFinite(n)) next = n + 1;
    }
    return `${prefix}${String(next).padStart(4, '0')}`;
  }

  // =========================================================================
  // PROCUREMENT REQUESTS
  // =========================================================================
  async createProcurementRequest(
    input: ProcurementRequestCreateInput,
    actor: CrmActor,
  ): Promise<ProcurementRequestDto> {
    if (input.orderId) {
      const ord = await OrderModel.findById(input.orderId).select('_id');
      if (!ord) throw new AppError(404, 'ORDER_NOT_FOUND', 'Linked export order not found');
    }

    const requestNumber = await this.nextSequence(
      ProcurementRequestModel as never,
      'requestNumber',
      'JDE-PR',
    );
    const actorName = actor.fullName ?? actor.email ?? 'Admin';
    const now = new Date();

    const doc = await ProcurementRequestModel.create({
      requestNumber,
      orderId: (input.orderId as never) ?? null,
      preferredSupplierIds: input.preferredSupplierIds as never[],
      selectedSupplierId: (input.selectedSupplierId as never) ?? null,
      items: input.items as never,
      requiredDate: input.requiredDate ? new Date(input.requiredDate) : null,
      notes: input.notes?.trim() || undefined,
      status: input.submitImmediately ? 'pending_approval' : 'draft',
      activities: [
        {
          eventType: 'pr_created',
          summary: `Procurement Request ${requestNumber} created (${input.items.length} line item(s))`,
          actorUserId: (actor.userId as never) ?? null,
          actorName,
          createdAt: now,
        },
      ],
      createdBy: (actor.userId as never) ?? null,
      updatedBy: (actor.userId as never) ?? null,
    });

    return this.getProcurementRequestById(String(doc._id));
  }

  async listProcurementRequests(query: ProcurementRequestQueryInput): Promise<{
    items: ProcurementRequestDto[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }> {
    const filter: Record<string, unknown> = {};
    if (query.status !== 'all') filter.status = query.status;
    if (query.orderId) filter.orderId = query.orderId;

    const docs = await ProcurementRequestModel.find(filter)
      .populate('orderId', 'orderNumber')
      .populate('selectedSupplierId', 'companyName verifiedStatus')
      .populate('preferredSupplierIds', 'companyName')
      .sort({ createdAt: -1 });

    const searchLower = query.search?.trim().toLowerCase() ?? '';
    const filtered = docs.filter((doc) => {
      if (!searchLower) return true;
      const text = [
        doc.requestNumber,
        ...doc.items.map((it) => `${it.productName} ${it.grade}`),
      ]
        .join(' ')
        .toLowerCase();
      return text.includes(searchLower);
    });

    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / query.limit));
    const start = (query.page - 1) * query.limit;
    const slice = filtered.slice(start, start + query.limit);

    const items = await Promise.all(
      slice.map(async (d) => {
        const qc = await SupplierQuotationModel.countDocuments({ procurementRequestId: d._id });
        return mapPrDto(d, qc);
      }),
    );
    return { items, total, page: query.page, limit: query.limit, totalPages };
  }

  async getProcurementRequestById(id: string): Promise<ProcurementRequestDto> {
    const doc = await ProcurementRequestModel.findById(id)
      .populate('orderId', 'orderNumber')
      .populate('selectedSupplierId', 'companyName verifiedStatus')
      .populate('preferredSupplierIds', 'companyName');
    if (!doc) {
      throw new AppError(404, 'PR_NOT_FOUND', 'Procurement request not found');
    }
    const qc = await SupplierQuotationModel.countDocuments({ procurementRequestId: doc._id });
    return mapPrDto(doc, qc);
  }

  async approveProcurementRequest(
    id: string,
    input: ProcurementRequestApproveInput,
    actor: CrmActor,
  ): Promise<ProcurementRequestDto> {
    if (!actor.userId) throw new AppError(401, 'UNAUTHORIZED', 'Authenticated user required');
    const doc = await ProcurementRequestModel.findById(id);
    if (!doc) {
      throw new AppError(404, 'PR_NOT_FOUND', 'Procurement request not found');
    }
    if (doc.status === 'po_issued' || doc.status === 'cancelled') {
      throw new AppError(400, 'INVALID_PR_STATE', `Cannot modify PR in status ${doc.status}`);
    }

    const now = new Date();
    const actorName = actor.fullName ?? actor.email ?? 'Approver';
    doc.status = input.decision;
    doc.approvedBy = actor.userId as never;
    doc.approvedByName = actorName;
    doc.approvedAt = now;
    doc.approvalNote = input.note?.trim() || undefined;
    if (input.selectedSupplierId !== undefined) {
      doc.selectedSupplierId = (input.selectedSupplierId as never) ?? null;
    }
    doc.updatedBy = actor.userId as never;
    doc.activities.push({
      eventType: `pr_${input.decision}`,
      summary: `Procurement Request ${input.decision.toUpperCase()} by ${actorName}${input.note ? ` (${input.note.trim()})` : ''}`,
      actorUserId: actor.userId as never,
      actorName,
      createdAt: now,
    });
    await doc.save();

    return this.getProcurementRequestById(id);
  }

  // =========================================================================
  // SUPPLIER QUOTATIONS & COMPARISON
  // =========================================================================
  async recordSupplierQuotation(
    input: SupplierQuotationCreateInput,
    actor: CrmActor,
  ): Promise<SupplierQuotationDto> {
    const sup = await SupplierModel.findById(input.supplierId);
    if (!sup) throw new AppError(404, 'SUPPLIER_NOT_FOUND', 'Supplier not found');

    if (input.procurementRequestId) {
      const pr = await ProcurementRequestModel.findById(input.procurementRequestId).select('_id');
      if (!pr) throw new AppError(404, 'PR_NOT_FOUND', 'Linked procurement request not found');
    }

    const totals = calculateQuotationTotals({
      items: input.items,
      packagingCharges: input.packagingCharges,
      freightCharges: input.freightCharges,
      insuranceCharges: 0,
      otherCharges: input.otherCharges,
    });

    const quoteNumber = await this.nextSequence(
      SupplierQuotationModel as never,
      'quoteNumber',
      'JDE-SQ',
    );

    const doc = await SupplierQuotationModel.create({
      quoteNumber,
      procurementRequestId: (input.procurementRequestId as never) ?? null,
      supplierId: sup._id,
      items: totals.items as never,
      packagingCharges: totals.packagingCharges,
      freightCharges: totals.freightCharges,
      otherCharges: totals.otherCharges,
      subtotal: totals.subtotal,
      totalAmount: totals.totalAmount,
      currency: input.currency,
      deliveryTerms: input.deliveryTerms.trim(),
      paymentTerms: input.paymentTerms.trim(),
      validUntil: new Date(input.validUntil),
      notes: input.notes?.trim() || undefined,
      supportingDocumentIds: input.supportingDocumentIds as never[],
      status: input.status,
      createdBy: (actor.userId as never) ?? null,
    });

    sup.activities.push({
      eventType: 'supplier_quotation_recorded',
      summary: `Recorded supplier quotation ${quoteNumber} (${formatCurrencyAmount(totals.totalAmount, input.currency)})`,
      actorUserId: (actor.userId as never) ?? null,
      actorName: actor.fullName ?? actor.email ?? 'Admin',
      createdAt: new Date(),
    });
    await sup.save();

    const populated = await SupplierQuotationModel.findById(doc._id)
      .populate('supplierId', 'companyName location state verifiedStatus')
      .populate('procurementRequestId', 'requestNumber');
    return mapSqDto(populated!);
  }

  async listSupplierQuotations(filters?: {
    procurementRequestId?: string;
    supplierId?: string;
  }): Promise<SupplierQuotationDto[]> {
    const q: Record<string, unknown> = {};
    if (filters?.procurementRequestId) q.procurementRequestId = filters.procurementRequestId;
    if (filters?.supplierId) q.supplierId = filters.supplierId;

    const docs = await SupplierQuotationModel.find(q)
      .populate('supplierId', 'companyName location state verifiedStatus')
      .populate('procurementRequestId', 'requestNumber')
      .sort({ totalAmount: 1, createdAt: -1 });
    return docs.map(mapSqDto);
  }

  async compareSupplierQuotations(params: {
    procurementRequestId?: string;
    quotationIds?: string[];
  }): Promise<SupplierQuotationComparisonDto> {
    let docs: SupplierQuotationDocument[] = [];
    if (params.quotationIds && params.quotationIds.length > 0) {
      const fetched = await Promise.all(
        params.quotationIds.map((id) =>
          SupplierQuotationModel.findById(id)
            .populate('supplierId', 'companyName location state verifiedStatus')
            .populate('procurementRequestId', 'requestNumber'),
        ),
      );
      docs = fetched.filter((d): d is SupplierQuotationDocument => Boolean(d));
    } else if (params.procurementRequestId) {
      docs = await SupplierQuotationModel.find({
        procurementRequestId: params.procurementRequestId,
      })
        .populate('supplierId', 'companyName location state verifiedStatus')
        .populate('procurementRequestId', 'requestNumber')
        .sort({ totalAmount: 1 });
    }

    const mapped = docs.map(mapSqDto);
    const lowestByCurrency = new Map<
      CurrencyCode,
      {
        currency: CurrencyCode;
        quotationId: string;
        quoteNumber: string;
        supplierName: string;
        totalAmount: number;
      }
    >();

    for (const q of mapped) {
      if (q.status === 'rejected' || q.status === 'expired') continue;
      const existing = lowestByCurrency.get(q.currency);
      if (!existing || q.totalAmount < existing.totalAmount) {
        lowestByCurrency.set(q.currency, {
          currency: q.currency,
          quotationId: q.id,
          quoteNumber: q.quoteNumber,
          supplierName: q.supplier.companyName,
          totalAmount: q.totalAmount,
        });
      }
    }

    return {
      procurementRequestId: params.procurementRequestId ?? null,
      quotations: mapped,
      lowestTotalByCurrency: Array.from(lowestByCurrency.values()),
    };
  }

  async updateSupplierQuotationStatus(
    id: string,
    status: SupplierQuotationStatus,
  ): Promise<SupplierQuotationDto> {
    const doc = await SupplierQuotationModel.findById(id)
      .populate('supplierId', 'companyName location state verifiedStatus')
      .populate('procurementRequestId', 'requestNumber');
    if (!doc) throw new AppError(404, 'SUPPLIER_QUOTE_NOT_FOUND', 'Supplier quotation not found');
    doc.status = status;
    await doc.save();
    return mapSqDto(doc);
  }

  // =========================================================================
  // PURCHASE ORDERS, REVISIONS, APPROVALS & PO PDF
  // =========================================================================
  private async loadPopulatedPo(id: string): Promise<PurchaseOrderDocument> {
    const doc = await PurchaseOrderModel.findById(id)
      .populate('supplierId', 'supplierCode companyName location state country email phone verifiedStatus')
      .populate('procurementRequestId', 'requestNumber')
      .populate('supplierQuotationId', 'quoteNumber')
      .populate('orderId', 'orderNumber');
    if (!doc) throw new AppError(404, 'PO_NOT_FOUND', 'Purchase order not found');
    return doc;
  }

  private async enrichPoDto(doc: PurchaseOrderDocument): Promise<PurchaseOrderDto> {
    const [payments, grnCount] = await Promise.all([
      PaymentModel.find({ purchaseOrderId: doc._id }).sort({ createdAt: -1 }),
      GoodsReceiptModel.countDocuments({ purchaseOrderId: doc._id }),
    ]);
    return mapPoDto(doc, payments, grnCount);
  }

  async createPurchaseOrder(
    input: PurchaseOrderCreateInput,
    actor: CrmActor,
  ): Promise<PurchaseOrderDto> {
    const sup = await SupplierModel.findById(input.supplierId);
    if (!sup) throw new AppError(404, 'SUPPLIER_NOT_FOUND', 'Supplier not found');

    const totals = calculateQuotationTotals({
      items: input.items,
      packagingCharges: input.packagingCharges,
      freightCharges: input.freightCharges,
      insuranceCharges: 0,
      otherCharges: input.otherCharges,
    });

    const poNumber = await this.nextSequence(
      PurchaseOrderModel as never,
      'poNumber',
      'JDE-PO',
    );
    const now = new Date();
    const actorName = actor.fullName ?? actor.email ?? 'Admin';
    const initialStatus: PurchaseOrderStatus = input.submitForApproval
      ? 'pending_approval'
      : 'draft';

    const doc = await PurchaseOrderModel.create({
      poNumber,
      supplierId: sup._id,
      procurementRequestId: (input.procurementRequestId as never) ?? null,
      supplierQuotationId: (input.supplierQuotationId as never) ?? null,
      orderId: (input.orderId as never) ?? null,
      revisionNumber: 1,
      revisions: [],
      items: totals.items as never,
      subtotal: totals.subtotal,
      packagingCharges: totals.packagingCharges,
      freightCharges: totals.freightCharges,
      otherCharges: totals.otherCharges,
      chargesTotal: totals.chargesTotal,
      totalAmount: totals.totalAmount,
      currency: input.currency,
      deliveryTerms: input.deliveryTerms.trim(),
      paymentTerms: input.paymentTerms.trim(),
      expectedDeliveryDate: input.expectedDeliveryDate
        ? new Date(input.expectedDeliveryDate)
        : null,
      notes: input.notes?.trim() || undefined,
      approvalStatus: input.submitForApproval ? 'pending_approval' : 'not_submitted',
      status: initialStatus,
      paymentStatus: 'pending',
      paymentSummary: {
        totalPaid: 0,
        unverifiedPending: 0,
        outstandingAmount: totals.totalAmount,
        verifiedPaymentCount: 0,
      },
      statusHistory: [
        {
          status: initialStatus,
          note: `Purchase Order ${poNumber} created`,
          changedBy: (actor.userId as never) ?? null,
          changedByName: actorName,
          changedAt: now,
        },
      ],
      activities: [
        {
          eventType: 'po_created',
          summary: `Purchase Order ${poNumber} created for ${sup.companyName} (${formatCurrencyAmount(totals.totalAmount, input.currency)})`,
          actorUserId: (actor.userId as never) ?? null,
          actorName,
          createdAt: now,
        },
      ],
      createdBy: (actor.userId as never) ?? null,
      updatedBy: (actor.userId as never) ?? null,
    });

    sup.activities.push({
      eventType: 'supplier_po_created',
      summary: `Purchase Order ${poNumber} created (${formatCurrencyAmount(totals.totalAmount, input.currency)})`,
      actorUserId: (actor.userId as never) ?? null,
      actorName,
      createdAt: now,
    });
    await sup.save();

    if (input.supplierQuotationId) {
      await SupplierQuotationModel.updateOne(
        { _id: input.supplierQuotationId },
        { status: 'selected' },
      );
    }
    if (input.procurementRequestId) {
      await ProcurementRequestModel.updateOne(
        { _id: input.procurementRequestId },
        { status: 'po_issued', selectedSupplierId: sup._id },
      );
    }

    const populated = await this.loadPopulatedPo(String(doc._id));
    return this.enrichPoDto(populated);
  }

  async createPoFromSupplierQuotation(
    quotationId: string,
    input: PurchaseOrderFromQuoteInput,
    actor: CrmActor,
  ): Promise<PurchaseOrderDto> {
    const sq = await SupplierQuotationModel.findById(quotationId);
    if (!sq) throw new AppError(404, 'SUPPLIER_QUOTE_NOT_FOUND', 'Supplier quotation not found');

    if (sq.procurementRequestId) {
      const pr = await ProcurementRequestModel.findById(sq.procurementRequestId);
      if (pr && pr.status === 'rejected') {
        throw new AppError(400, 'PR_REJECTED', 'Cannot issue PO for a rejected procurement request');
      }
    }

    return this.createPurchaseOrder(
      {
        supplierId: String(sq.supplierId),
        procurementRequestId: sq.procurementRequestId ? String(sq.procurementRequestId) : null,
        supplierQuotationId: String(sq._id),
        orderId: input.orderId ?? null,
        items: sq.items.map((it) => ({
          productId: it.productId ? String(it.productId) : null,
          productName: it.productName,
          grade: it.grade,
          specifications: it.specifications,
          packaging: it.packaging,
          quantity: it.quantity,
          unit: it.unit,
          unitPrice: it.unitPrice,
        })),
        packagingCharges: sq.packagingCharges,
        freightCharges: sq.freightCharges,
        otherCharges: sq.otherCharges.map((c) => ({ label: c.label, amount: c.amount })),
        currency: sq.currency,
        deliveryTerms: input.deliveryTerms?.trim() || sq.deliveryTerms,
        paymentTerms: input.paymentTerms?.trim() || sq.paymentTerms,
        expectedDeliveryDate: input.expectedDeliveryDate ?? null,
        notes: input.notes?.trim() || sq.notes,
        submitForApproval: input.submitForApproval,
      },
      actor,
    );
  }

  async listPurchaseOrders(query: PurchaseOrderQueryInput): Promise<{
    items: PurchaseOrderDto[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }> {
    const filter: Record<string, unknown> = {};
    if (query.status !== 'all') filter.status = query.status;
    if (query.supplierId) filter.supplierId = query.supplierId;
    if (query.currency !== 'all') filter.currency = query.currency;

    const docs = await PurchaseOrderModel.find(filter)
      .populate('supplierId', 'supplierCode companyName location state country email phone verifiedStatus')
      .populate('procurementRequestId', 'requestNumber')
      .populate('supplierQuotationId', 'quoteNumber')
      .populate('orderId', 'orderNumber')
      .sort({ createdAt: -1 });

    const searchLower = query.search?.trim().toLowerCase() ?? '';
    const filtered = docs.filter((doc) => {
      if (!searchLower) return true;
      const supObj = doc.supplierId as unknown as { companyName?: string } | null;
      const text = [
        doc.poNumber,
        supObj?.companyName ?? '',
        ...doc.items.map((it) => `${it.productName} ${it.grade}`),
      ]
        .join(' ')
        .toLowerCase();
      return text.includes(searchLower);
    });

    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / query.limit));
    const start = (query.page - 1) * query.limit;
    const slice = filtered.slice(start, start + query.limit);

    const items = await Promise.all(slice.map((d) => this.enrichPoDto(d)));
    return { items, total, page: query.page, limit: query.limit, totalPages };
  }

  async getPurchaseOrderById(id: string): Promise<PurchaseOrderDto> {
    const doc = await this.loadPopulatedPo(id);
    return this.enrichPoDto(doc);
  }

  async revisePurchaseOrder(
    id: string,
    input: PurchaseOrderReviseInput,
    actor: CrmActor,
  ): Promise<PurchaseOrderDto> {
    if (!actor.userId) throw new AppError(401, 'UNAUTHORIZED', 'Authenticated user required');
    const doc = await this.loadPopulatedPo(id);
    if (doc.status === 'completed' || doc.status === 'cancelled') {
      throw new AppError(400, 'PO_LOCKED', `Cannot revise a ${doc.status} purchase order`);
    }

    const now = new Date();
    const actorName = actor.fullName ?? actor.email ?? 'Admin';

    // Snapshot previous revision before updating
    doc.revisions.push({
      revisionNumber: doc.revisionNumber,
      revisionNote: input.revisionNote.trim(),
      items: doc.items,
      subtotal: doc.subtotal,
      packagingCharges: doc.packagingCharges,
      freightCharges: doc.freightCharges,
      otherCharges: doc.otherCharges,
      chargesTotal: doc.chargesTotal,
      totalAmount: doc.totalAmount,
      currency: doc.currency,
      deliveryTerms: doc.deliveryTerms,
      paymentTerms: doc.paymentTerms,
      expectedDeliveryDate: doc.expectedDeliveryDate ?? null,
      revisedBy: actor.userId as never,
      revisedByName: actorName,
      revisedAt: now,
    });

    const totals = calculateQuotationTotals({
      items:
        input.items ??
        doc.items.map((it) => ({
          productId: it.productId ? String(it.productId) : null,
          productName: it.productName,
          grade: it.grade,
          specifications: it.specifications,
          packaging: it.packaging,
          quantity: it.quantity,
          unit: it.unit,
          unitPrice: it.unitPrice,
        })),
      packagingCharges: input.packagingCharges ?? doc.packagingCharges,
      freightCharges: input.freightCharges ?? doc.freightCharges,
      insuranceCharges: 0,
      otherCharges:
        input.otherCharges ??
        doc.otherCharges.map((c) => ({ label: c.label, amount: c.amount })),
    });

    doc.revisionNumber += 1;
    doc.items = totals.items as never;
    doc.subtotal = totals.subtotal;
    doc.packagingCharges = totals.packagingCharges;
    doc.freightCharges = totals.freightCharges;
    doc.otherCharges = totals.otherCharges;
    doc.chargesTotal = totals.chargesTotal;
    doc.totalAmount = totals.totalAmount;
    if (input.currency) doc.currency = input.currency;
    if (input.deliveryTerms) doc.deliveryTerms = input.deliveryTerms.trim();
    if (input.paymentTerms) doc.paymentTerms = input.paymentTerms.trim();
    if (input.expectedDeliveryDate !== undefined) {
      doc.expectedDeliveryDate = input.expectedDeliveryDate
        ? new Date(input.expectedDeliveryDate)
        : null;
    }
    if (input.notes !== undefined) doc.notes = input.notes.trim() || undefined;

    // Require fresh approval after financial/commercial revision
    doc.approvalStatus = 'pending_approval';
    doc.status = 'pending_approval';
    doc.updatedBy = actor.userId as never;
    doc.activities.push({
      eventType: 'po_revised',
      summary: `Revised to Rev #${doc.revisionNumber}: ${input.revisionNote.trim()}`,
      actorUserId: actor.userId as never,
      actorName,
      createdAt: now,
    });
    await doc.save();

    const payments = await PaymentModel.find({ purchaseOrderId: doc._id });
    const stats = computePoPaymentStats(doc.totalAmount, payments);
    doc.paymentStatus = stats.paymentStatus;
    doc.paymentSummary = {
      totalPaid: stats.totalPaid,
      unverifiedPending: stats.unverifiedPending,
      outstandingAmount: stats.outstandingAmount,
      verifiedPaymentCount: stats.verifiedPaymentCount,
    };
    await doc.save();

    return this.getPurchaseOrderById(id);
  }

  async submitPoForApproval(id: string, actor: CrmActor): Promise<PurchaseOrderDto> {
    const doc = await this.loadPopulatedPo(id);
    if (doc.status !== 'draft' && doc.approvalStatus !== 'rejected') {
      throw new AppError(400, 'INVALID_PO_STATE', 'Only draft or rejected POs can be submitted for approval');
    }
    const now = new Date();
    const actorName = actor.fullName ?? actor.email ?? 'Admin';
    doc.approvalStatus = 'pending_approval';
    doc.status = 'pending_approval';
    doc.statusHistory.push({
      status: 'pending_approval',
      note: 'Submitted for purchase approval',
      changedBy: (actor.userId as never) ?? null,
      changedByName: actorName,
      changedAt: now,
    });
    doc.activities.push({
      eventType: 'po_submitted_for_approval',
      summary: `PO submitted for internal approval by ${actorName}`,
      actorUserId: (actor.userId as never) ?? null,
      actorName,
      createdAt: now,
    });
    await doc.save();
    return this.getPurchaseOrderById(id);
  }

  async approvePurchaseOrder(
    id: string,
    input: PurchaseOrderApproveInput,
    actor: CrmActor,
  ): Promise<PurchaseOrderDto> {
    if (!actor.userId) throw new AppError(401, 'UNAUTHORIZED', 'Authenticated user required');
    const doc = await this.loadPopulatedPo(id);
    const now = new Date();
    const actorName = actor.fullName ?? actor.email ?? 'Approver';

    doc.approvalStatus = input.decision;
    doc.approvedBy = actor.userId as never;
    doc.approvedByName = actorName;
    doc.approvedAt = now;
    doc.approvalNote = input.note?.trim() || undefined;

    const nextStatus: PurchaseOrderStatus =
      input.decision === 'rejected'
        ? 'draft'
        : input.issueImmediately
          ? 'issued'
          : 'approved';

    doc.status = nextStatus;
    doc.statusHistory.push({
      status: nextStatus,
      note: `Approval ${input.decision}: ${input.note?.trim() || nextStatus}`,
      changedBy: actor.userId as never,
      changedByName: actorName,
      changedAt: now,
    });
    doc.activities.push({
      eventType: `po_${input.decision}`,
      summary: `Purchase Order ${input.decision.toUpperCase()} by ${actorName} (${nextStatus})`,
      actorUserId: actor.userId as never,
      actorName,
      createdAt: now,
    });
    await doc.save();

    return this.getPurchaseOrderById(id);
  }

  async updatePurchaseOrderStatus(
    id: string,
    input: PurchaseOrderStatusInput,
    actor: CrmActor,
  ): Promise<PurchaseOrderDto> {
    const doc = await this.loadPopulatedPo(id);
    if (
      (input.status === 'issued' || input.status === 'acknowledged') &&
      doc.approvalStatus !== 'approved'
    ) {
      throw new AppError(
        400,
        'PO_APPROVAL_REQUIRED',
        'Purchase Order must be approved before issuing to supplier.',
      );
    }

    const now = new Date();
    const actorName = actor.fullName ?? actor.email ?? 'Admin';
    doc.status = input.status;
    doc.updatedBy = (actor.userId as never) ?? null;
    doc.statusHistory.push({
      status: input.status,
      note: input.note?.trim(),
      changedBy: (actor.userId as never) ?? null,
      changedByName: actorName,
      changedAt: now,
    });
    doc.activities.push({
      eventType: 'po_status_changed',
      summary: `PO status moved to ${input.status}${input.note ? ` (${input.note.trim()})` : ''}`,
      actorUserId: (actor.userId as never) ?? null,
      actorName,
      createdAt: now,
    });
    await doc.save();

    return this.getPurchaseOrderById(id);
  }

  async generatePurchaseOrderPdf(
    id: string,
    actor: CrmActor,
  ): Promise<{ po: PurchaseOrderDto; buffer: Buffer; filename: string; documentId: string }> {
    const doc = await this.loadPopulatedPo(id);
    const payments = await PaymentModel.find({ purchaseOrderId: doc._id });
    const stats = computePoPaymentStats(doc.totalAmount, payments);

    const supObj = doc.supplierId as unknown as {
      _id: unknown;
      supplierCode?: string;
      companyName?: string;
      location?: string;
      state?: string;
      country?: string;
      email?: string;
      phone?: string;
      verifiedStatus?: string;
    };

    const buffer = await this.poPdfService.generatePoPdf({
      poNumber: doc.poNumber,
      revisionNumber: doc.revisionNumber,
      status: doc.status,
      issuedDate: doc.approvedAt ?? (doc.get('createdAt') as Date | undefined) ?? new Date(),
      expectedDeliveryDate: doc.expectedDeliveryDate,
      supplier: {
        supplierCode: supObj?.supplierCode ?? '',
        companyName: supObj?.companyName ?? 'Supplier',
        location: supObj?.location ?? '',
        state: supObj?.state ?? '',
        country: supObj?.country ?? 'India',
        email: supObj?.email,
        phone: supObj?.phone,
        verifiedStatus: supObj?.verifiedStatus ?? 'pending',
      },
      items: doc.items.map((it) => ({
        productId: it.productId ? String(it.productId) : null,
        productName: it.productName,
        grade: it.grade,
        specifications: it.specifications,
        packaging: it.packaging,
        quantity: it.quantity,
        unit: it.unit,
        unitPrice: it.unitPrice,
        lineTotal: it.lineTotal,
      })),
      currency: doc.currency,
      subtotal: doc.subtotal,
      packagingCharges: doc.packagingCharges,
      freightCharges: doc.freightCharges,
      otherCharges: doc.otherCharges.map((c) => ({ label: c.label, amount: c.amount })),
      totalAmount: doc.totalAmount,
      totalPaid: stats.totalPaid,
      outstandingAmount: stats.outstandingAmount,
      deliveryTerms: doc.deliveryTerms,
      paymentTerms: doc.paymentTerms,
      notes: doc.notes,
    });

    const filename = `${doc.poNumber}-Rev${doc.revisionNumber}.pdf`;
    const saved = await this.storage.uploadObject({
      scope: 'private',
      folder: `purchase-orders/${doc.poNumber.toLowerCase()}`,
      originalFilename: filename,
      buffer,
      contentType: 'application/pdf',
    });
    const checksum = crypto.createHash('sha256').update(buffer).digest('hex');

    const tradeDoc = await DocumentModel.create({
      title: `Purchase Order ${doc.poNumber} (Rev #${doc.revisionNumber})`,
      category: 'purchase_order_pdf',
      visibility: 'admin_only',
      supplierId: supObj?._id ?? doc.supplierId,
      purchaseOrderId: doc._id,
      procurementRequestId: doc.procurementRequestId ?? null,
      storageDriver: saved.storageDriver,
      storageKey: saved.storageKey,
      originalFilename: filename,
      mimeType: 'application/pdf',
      sizeBytes: saved.sizeBytes,
      checksumSha256: checksum,
      checklistStatus: 'approved',
      uploadedBy: (actor.userId as never) ?? null,
    });

    doc.pdfDocumentId = tradeDoc._id as never;
    doc.activities.push({
      eventType: 'po_pdf_generated',
      summary: `Generated Purchase Order PDF (${filename})`,
      actorUserId: (actor.userId as never) ?? null,
      actorName: actor.fullName ?? actor.email ?? 'Admin',
      createdAt: new Date(),
    });
    await doc.save();

    return {
      po: await this.getPurchaseOrderById(id),
      buffer,
      filename,
      documentId: String(tradeDoc._id),
    };
  }

  async downloadPurchaseOrderPdf(
    id: string,
    actor: CrmActor,
  ): Promise<{ buffer: Buffer; filename: string }> {
    const doc = await this.loadPopulatedPo(id);
    if (doc.pdfDocumentId) {
      const pdfDoc = await DocumentModel.findById(doc.pdfDocumentId);
      if (pdfDoc) {
        try {
          const obj = await this.storage.readPrivateObject(pdfDoc.storageKey);
          return { buffer: obj.buffer, filename: pdfDoc.originalFilename };
        } catch {
          // regenerate cleanly below
        }
      }
    }
    const generated = await this.generatePurchaseOrderPdf(id, actor);
    return { buffer: generated.buffer, filename: generated.filename };
  }

  // =========================================================================
  // GOODS RECEIVING, QUALITY CONTROL & STRICT INVENTORY INTEGRATION
  // =========================================================================
  async createGoodsReceipt(
    purchaseOrderId: string,
    input: GoodsReceiptCreateInput,
    actor: CrmActor,
  ): Promise<GoodsReceiptDto> {
    const po = await this.loadPopulatedPo(purchaseOrderId);
    if (po.status === 'draft' || po.status === 'pending_approval' || po.status === 'cancelled') {
      throw new AppError(
        400,
        'PO_NOT_RECEIVABLE',
        'Goods receipt requires an approved/issued purchase order.',
      );
    }

    const mappedItems = input.items.map((line) => {
      const poLine = po.items[line.poItemIndex];
      if (!poLine) {
        throw new AppError(
          400,
          'INVALID_PO_ITEM_INDEX',
          `PO line item index ${line.poItemIndex} does not exist.`,
        );
      }
      const ordered = poLine.quantity;
      const received = line.receivedQuantity;
      const shortage = roundCurrency(Math.max(0, ordered - received));
      const excess = roundCurrency(Math.max(0, received - ordered));

      return {
        poItemIndex: line.poItemIndex,
        productId: poLine.productId ?? null,
        productName: poLine.productName,
        grade: poLine.grade,
        unit: poLine.unit,
        orderedQuantity: ordered,
        receivedQuantity: received,
        // Pending QC inspection: acceptedQuantity stays 0 until explicitly inspected
        acceptedQuantity: 0,
        rejectedQuantity: 0,
        shortageQuantity: shortage,
        excessQuantity: excess,
        storageLocation: line.storageLocation?.trim() || undefined,
        batchLotRef: line.batchLotRef?.trim() || undefined,
      };
    });

    const grnNumber = await this.nextSequence(
      GoodsReceiptModel as never,
      'grnNumber',
      'JDE-GRN',
    );
    const supRef = (po.supplierId as unknown as { _id?: unknown })?._id ?? po.supplierId;

    const doc = await GoodsReceiptModel.create({
      grnNumber,
      purchaseOrderId: po._id,
      supplierId: supRef,
      receivedDate: input.receivedDate ? new Date(input.receivedDate) : new Date(),
      items: mappedItems,
      qualityInspection: {
        overallResult: 'pending',
        customSpecs: [],
      },
      inspectionCompleted: false,
      inventoryPosted: false,
      attachmentDocumentIds: input.attachmentDocumentIds as never[],
      notes: input.notes?.trim() || undefined,
      receivedBy: (actor.userId as never) ?? null,
    });

    po.activities.push({
      eventType: 'po_goods_received_pending_qc',
      summary: `Logged Goods Receipt ${grnNumber} (${mappedItems.length} line(s)) awaiting Quality Control inspection`,
      actorUserId: (actor.userId as never) ?? null,
      actorName: actor.fullName ?? actor.email ?? 'Warehouse Staff',
      createdAt: new Date(),
    });
    await po.save();

    return this.getGoodsReceiptById(String(doc._id));
  }

  async inspectGoodsReceipt(
    grnId: string,
    input: GoodsReceiptInspectInput,
    actor: CrmActor,
  ): Promise<{ grn: GoodsReceiptDto; inventoryCreatedCount: number }> {
    if (!actor.userId) throw new AppError(401, 'UNAUTHORIZED', 'Authenticated user required');

    const grn = await GoodsReceiptModel.findById(grnId)
      .populate('purchaseOrderId', 'poNumber status')
      .populate('supplierId', 'companyName');
    if (!grn) throw new AppError(404, 'GRN_NOT_FOUND', 'Goods receipt record not found');
    if (grn.inspectionCompleted || grn.inventoryPosted) {
      throw new AppError(
        409,
        'QC_ALREADY_COMPLETED',
        'Quality control inspection has already been finalized for this goods receipt.',
      );
    }

    const now = new Date();
    const actorName = actor.fullName ?? actor.email ?? 'QC Inspector';

    // Update accepted / rejected item decisions rigorously
    const decisionMap = new Map(
      (input.itemDecisions ?? []).map((d) => [d.poItemIndex, d]),
    );

    for (const item of grn.items) {
      if (input.overallResult === 'fail') {
        item.acceptedQuantity = 0;
        item.rejectedQuantity = item.receivedQuantity;
      } else {
        const decision = decisionMap.get(item.poItemIndex);
        if (decision) {
          if (decision.acceptedQuantity + decision.rejectedQuantity > item.receivedQuantity + 0.0001) {
            throw new AppError(
              400,
              'INVALID_QC_QUANTITIES',
              `Accepted + rejected quantities exceed received quantity for ${item.productName}.`,
            );
          }
          item.acceptedQuantity = decision.acceptedQuantity;
          item.rejectedQuantity = decision.rejectedQuantity;
          item.storageLocation = decision.storageLocation.trim();
          item.batchLotRef = decision.batchLotRef.trim();
        } else {
          // If no explicit override on pass, accept full received quantity unless rejected specified
          item.acceptedQuantity = item.receivedQuantity;
          item.rejectedQuantity = 0;
          item.storageLocation = item.storageLocation || 'Bhopal Main Warehouse';
          item.batchLotRef =
            item.batchLotRef || `${grn.grnNumber}-L${item.poItemIndex + 1}`;
        }
      }
    }

    grn.qualityInspection = {
      overallResult: input.overallResult,
      productGradeChecked: input.productGradeChecked?.trim() || undefined,
      moisturePercent: input.moisturePercent ?? null,
      brokenGrainPercent: input.brokenGrainPercent ?? null,
      foreignMatterPercent: input.foreignMatterPercent ?? null,
      packagingCondition: input.packagingCondition?.trim() || undefined,
      customSpecs: input.customSpecs ?? [],
      inspectorId: actor.userId as never,
      inspectorName: actorName,
      inspectedAt: now,
      notes: input.notes?.trim() || undefined,
    };
    grn.inspectionCompleted = true;

    let inventoryCreatedCount = 0;
    const poRef = (grn.purchaseOrderId as unknown as { _id?: unknown })?._id ?? grn.purchaseOrderId;
    const supRef = (grn.supplierId as unknown as { _id?: unknown })?._id ?? grn.supplierId;

    // Post inventory STRICTLY for accepted quantities on 'pass' or 'conditional'
    if (input.overallResult === 'pass' || input.overallResult === 'conditional') {
      for (const item of grn.items) {
        if (item.acceptedQuantity <= 0) continue;
        const lotCode = await this.nextSequence(
          InventoryItemModel as never,
          'lotCode',
          'JDE-INV',
        );
        await InventoryItemModel.create({
          lotCode,
          productId: item.productId ?? null,
          productName: item.productName,
          grade: item.grade,
          category: inferCommodityCategory(item.productName),
          quantityAvailable: item.acceptedQuantity,
          unit: item.unit,
          storageLocation: item.storageLocation || 'Bhopal Main Warehouse',
          batchLotRef: item.batchLotRef || `${grn.grnNumber}-L${item.poItemIndex + 1}`,
          receivedDate: grn.receivedDate ?? now,
          supplierId: supRef,
          purchaseOrderId: poRef,
          goodsReceiptId: grn._id,
          qcStatus: input.overallResult,
          notes: `Accepted via ${grn.grnNumber} (${input.overallResult.toUpperCase()})`,
          createdBy: actor.userId as never,
        });
        inventoryCreatedCount += 1;
      }
      grn.inventoryPosted = inventoryCreatedCount > 0;
    }

    await grn.save();

    // Update parent PurchaseOrder receipt completion status based on accepted vs ordered
    const po = await PurchaseOrderModel.findById(poRef);
    if (po) {
      const allPoGrns = await GoodsReceiptModel.find({
        purchaseOrderId: po._id,
        inspectionCompleted: true,
      });
      const acceptedByIndex = new Map<number, number>();
      for (const g of allPoGrns) {
        for (const it of g.items) {
          acceptedByIndex.set(
            it.poItemIndex,
            (acceptedByIndex.get(it.poItemIndex) ?? 0) + (it.acceptedQuantity || 0),
          );
        }
      }

      const anyAccepted = Array.from(acceptedByIndex.values()).some((v) => v > 0);
      const allFulfilled = po.items.every(
        (poIt, idx) => (acceptedByIndex.get(idx) ?? 0) + 0.0001 >= poIt.quantity,
      );

      if (allFulfilled && anyAccepted) {
        po.status = 'received';
        po.statusHistory.push({
          status: 'received',
          note: `All ordered quantities accepted via ${grn.grnNumber}`,
          changedBy: actor.userId as never,
          changedByName: actorName,
          changedAt: now,
        });
      } else if (anyAccepted) {
        po.status = 'partially_received';
        po.statusHistory.push({
          status: 'partially_received',
          note: `Partial quantity accepted via ${grn.grnNumber} (${input.overallResult})`,
          changedBy: actor.userId as never,
          changedByName: actorName,
          changedAt: now,
        });
      }

      po.activities.push({
        eventType: 'po_qc_inspection_completed',
        summary: `QC Inspection on ${grn.grnNumber}: ${input.overallResult.toUpperCase()} (${inventoryCreatedCount} inventory lot(s) posted)`,
        actorUserId: actor.userId as never,
        actorName,
        createdAt: now,
      });
      await po.save();
    }

    return {
      grn: await this.getGoodsReceiptById(String(grn._id)),
      inventoryCreatedCount,
    };
  }

  async listGoodsReceipts(filters?: { purchaseOrderId?: string }): Promise<GoodsReceiptDto[]> {
    const q: Record<string, unknown> = {};
    if (filters?.purchaseOrderId) q.purchaseOrderId = filters.purchaseOrderId;

    const docs = await GoodsReceiptModel.find(q)
      .populate('purchaseOrderId', 'poNumber status')
      .populate('supplierId', 'companyName')
      .sort({ createdAt: -1 });
    return docs.map(mapGrnDto);
  }

  async getGoodsReceiptById(id: string): Promise<GoodsReceiptDto> {
    const doc = await GoodsReceiptModel.findById(id)
      .populate('purchaseOrderId', 'poNumber status')
      .populate('supplierId', 'companyName');
    if (!doc) throw new AppError(404, 'GRN_NOT_FOUND', 'Goods receipt record not found');
    return mapGrnDto(doc);
  }

  async listInventory(query: InventoryQueryInput): Promise<{
    items: InventoryItemDto[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }> {
    const filter: Record<string, unknown> = {};
    if (query.category !== 'all') filter.category = query.category;
    if (query.qcStatus !== 'all') filter.qcStatus = query.qcStatus;

    const docs = await InventoryItemModel.find(filter)
      .populate('supplierId', 'companyName')
      .populate('purchaseOrderId', 'poNumber')
      .populate('goodsReceiptId', 'grnNumber')
      .sort({ receivedDate: -1, createdAt: -1 });

    const searchLower = query.search?.trim().toLowerCase() ?? '';
    const filtered = docs.filter((doc) => {
      if (!searchLower) return true;
      const supObj = doc.supplierId as unknown as { companyName?: string } | null;
      const poObj = doc.purchaseOrderId as unknown as { poNumber?: string } | null;
      const text = [
        doc.lotCode,
        doc.productName,
        doc.grade,
        doc.batchLotRef,
        doc.storageLocation,
        supObj?.companyName ?? '',
        poObj?.poNumber ?? '',
      ]
        .join(' ')
        .toLowerCase();
      return text.includes(searchLower);
    });

    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / query.limit));
    const start = (query.page - 1) * query.limit;
    const slice = filtered.slice(start, start + query.limit);

    return {
      items: slice.map(mapInventoryDto),
      total,
      page: query.page,
      limit: query.limit,
      totalPages,
    };
  }

  // =========================================================================
  // SUPPLIER PAYMENTS & RECONCILIATION
  // =========================================================================
  async recordPoPayment(
    poId: string,
    input: SupplierPaymentRecordInput,
    actor: CrmActor,
  ): Promise<PurchaseOrderDto> {
    if (!actor.userId) throw new AppError(401, 'UNAUTHORIZED', 'Authenticated user required');
    const po = await this.loadPopulatedPo(poId);
    const supId = (po.supplierId as unknown as { _id?: unknown })?._id ?? po.supplierId;
    const now = new Date();
    const actorName = actor.fullName ?? actor.email ?? 'Finance Officer';

    const amount = roundCurrency(input.amount);
    const paidAmount = roundCurrency(input.paidAmount);
    const status: PaymentStatus = !input.verified
      ? 'pending'
      : paidAmount >= amount
        ? 'paid'
        : paidAmount > 0
          ? 'partial'
          : 'pending';

    await PaymentModel.create({
      invoiceNumber: input.invoiceNumber?.trim() || undefined,
      direction: 'outbound',
      orderId: null,
      buyerId: null,
      purchaseOrderId: po._id,
      supplierId: supId,
      type: input.type,
      currency: po.currency,
      amount,
      paidAmount,
      dueDate: input.dueDate ? new Date(input.dueDate) : null,
      paidAt: input.verified ? (input.paidAt ? new Date(input.paidAt) : now) : null,
      method: input.method?.trim() || undefined,
      reference: input.reference?.trim() || undefined,
      status,
      verified: Boolean(input.verified),
      verifiedBy: input.verified ? (actor.userId as never) : null,
      verifiedByName: input.verified ? actorName : null,
      verifiedAt: input.verified ? now : null,
      notes: input.notes?.trim() || undefined,
      recordedBy: actor.userId as never,
    });

    const payments = await PaymentModel.find({ purchaseOrderId: po._id }).sort({ createdAt: -1 });
    const stats = computePoPaymentStats(po.totalAmount, payments);
    po.paymentStatus = stats.paymentStatus;
    po.paymentSummary = {
      totalPaid: stats.totalPaid,
      unverifiedPending: stats.unverifiedPending,
      outstandingAmount: stats.outstandingAmount,
      verifiedPaymentCount: stats.verifiedPaymentCount,
    };
    po.activities.push({
      eventType: input.verified ? 'po_payment_verified' : 'po_payment_logged_unverified',
      summary: `${input.verified ? 'Verified' : 'Logged unverified'} supplier ${input.type} of ${formatCurrencyAmount(paidAmount || amount, po.currency)}`,
      actorUserId: actor.userId as never,
      actorName,
      createdAt: now,
    });
    await po.save();

    return this.getPurchaseOrderById(poId);
  }

  async verifyPoPayment(
    poId: string,
    paymentId: string,
    actor: CrmActor,
  ): Promise<PurchaseOrderDto> {
    if (!actor.userId) throw new AppError(401, 'UNAUTHORIZED', 'Authenticated user required');
    const po = await this.loadPopulatedPo(poId);
    const payment = await PaymentModel.findOne({ _id: paymentId, purchaseOrderId: po._id });
    if (!payment) throw new AppError(404, 'PAYMENT_NOT_FOUND', 'Payment record not found');
    if (payment.paidAmount <= 0) {
      throw new AppError(400, 'PAYMENT_AMOUNT_ZERO', 'Cannot verify payment with paidAmount = 0');
    }

    const now = new Date();
    const actorName = actor.fullName ?? actor.email ?? 'Finance Officer';
    payment.verified = true;
    payment.verifiedBy = actor.userId as never;
    payment.verifiedByName = actorName;
    payment.verifiedAt = now;
    payment.paidAt = payment.paidAt ?? now;
    payment.status = payment.paidAmount >= payment.amount ? 'paid' : 'partial';
    await payment.save();

    const payments = await PaymentModel.find({ purchaseOrderId: po._id }).sort({ createdAt: -1 });
    const stats = computePoPaymentStats(po.totalAmount, payments);
    po.paymentStatus = stats.paymentStatus;
    po.paymentSummary = {
      totalPaid: stats.totalPaid,
      unverifiedPending: stats.unverifiedPending,
      outstandingAmount: stats.outstandingAmount,
      verifiedPaymentCount: stats.verifiedPaymentCount,
    };
    po.activities.push({
      eventType: 'po_payment_verified',
      summary: `Verified supplier payment (${formatCurrencyAmount(payment.paidAmount, po.currency)}) by ${actorName}`,
      actorUserId: actor.userId as never,
      actorName,
      createdAt: now,
    });
    await po.save();

    return this.getPurchaseOrderById(poId);
  }

  // =========================================================================
  // ADMIN DASHBOARD KPIs & SUPPLIER PERFORMANCE
  // =========================================================================
  async getDashboardKpis(): Promise<ProcurementDashboardKpis> {
    const [suppliers, prs, pos, grns] = await Promise.all([
      SupplierModel.find({}).lean(),
      ProcurementRequestModel.find({}).lean(),
      PurchaseOrderModel.find({}).lean(),
      GoodsReceiptModel.find({}).lean(),
    ]);

    const totalSuppliers = suppliers.length;
    const activeSuppliers = suppliers.filter((s) => s.isActive !== false).length;
    const pendingVerificationSuppliers = suppliers.filter(
      (s) => s.verifiedStatus === 'pending',
    ).length;

    const totalProcurementRequests = prs.length;
    const pendingPurchaseApprovals =
      prs.filter((pr) => pr.status === 'pending_approval').length +
      pos.filter((po) => po.approvalStatus === 'pending_approval').length;

    const openPurchaseOrders = pos.filter(
      (po) => po.status !== 'completed' && po.status !== 'cancelled',
    ).length;
    const goodsAwaitingInspection = grns.filter((g) => !g.inspectionCompleted).length;

    const expByCur = new Map<
      CurrencyCode,
      { committedTotal: number; verifiedPaid: number; outstandingBalance: number; poCount: number }
    >();

    for (const po of pos) {
      if (po.status === 'cancelled') continue;
      const cur = expByCur.get(po.currency) ?? {
        committedTotal: 0,
        verifiedPaid: 0,
        outstandingBalance: 0,
        poCount: 0,
      };
      const paid = po.paymentSummary?.totalPaid ?? 0;
      const out = po.paymentSummary?.outstandingAmount ?? po.totalAmount;
      cur.committedTotal = roundCurrency(cur.committedTotal + po.totalAmount);
      cur.verifiedPaid = roundCurrency(cur.verifiedPaid + paid);
      cur.outstandingBalance = roundCurrency(cur.outstandingBalance + out);
      cur.poCount += 1;
      expByCur.set(po.currency, cur);
    }

    const supplierPerformance = suppliers.map((s) => {
      const sid = String(s._id);
      const sPos = pos.filter((p) => String(p.supplierId) === sid);
      const sGrns = grns.filter((g) => String(g.supplierId) === sid && g.inspectionCompleted);
      return {
        supplierId: sid,
        companyName: s.companyName,
        verifiedStatus: s.verifiedStatus,
        totalPos: sPos.length,
        completedPos: sPos.filter((p) => p.status === 'completed' || p.status === 'received').length,
        inspectedGrns: sGrns.length,
        passedQcCount: sGrns.filter(
          (g) =>
            g.qualityInspection?.overallResult === 'pass' ||
            g.qualityInspection?.overallResult === 'conditional',
        ).length,
        failedQcCount: sGrns.filter((g) => g.qualityInspection?.overallResult === 'fail').length,
      };
    });

    return {
      totalSuppliers,
      activeSuppliers,
      pendingVerificationSuppliers,
      totalProcurementRequests,
      pendingPurchaseApprovals,
      openPurchaseOrders,
      goodsAwaitingInspection,
      expenditureByCurrency: Array.from(expByCur.entries()).map(([currency, v]) => ({
        currency,
        ...v,
      })),
      supplierPerformance,
    };
  }
}
