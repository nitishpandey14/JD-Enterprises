import crypto from 'node:crypto';
import {
  isValidOrderStatusTransition,
  ORDER_STATUSES,
  ORDER_STATUS_LABELS,
  type CurrencyCode,
  type DocumentCategory,
  type OrderCommercialSnapshotDto,
  type OrderDashboardKpis,
  type OrderDocumentRefDto,
  type OrderDto,
  type OrderPaymentRecordDto,
  type OrderPaymentSummaryDto,
  type OrderStatus,
  type PaymentStatus,
} from '@jd/shared';
import {
  BuyerModel,
  DocumentModel,
  OrderModel,
  PaymentModel,
  QuotationModel,
  UserModel,
  type BuyerDocument,
  type OrderDocument,
  type PaymentDocument,
  type TradeDocument,
} from '@jd/database';
import type {
  OrderAssignInput,
  OrderConvertFromQuotationInput,
  OrderCreateManualInput,
  OrderDashboardQueryInput,
  OrderNoteInput,
  OrderPaymentRecordInput,
  OrderQueryInput,
  OrderStatusUpdateInput,
  OrderUpdateInput,
} from '@jd/validators';
import type { AppEnv } from '../../config/env.js';
import { AppError } from '../../middleware/errorHandler.js';
import type { EmailService } from '../../services/email.service.js';
import { OrderNotificationsService } from '../../services/order-notifications.service.js';
import { OrderPdfService } from '../../services/order-pdf.service.js';
import type { StorageService } from '../../services/storage.service.js';
import { buildSafeCsvBuffer, buildSafeXlsxBuffer } from '../../utils/export-builder.js';
import {
  calculateQuotationTotals,
  formatCurrencyAmount,
  roundCurrency,
} from '../../utils/quotation-calculator.js';
import type { CrmActor } from '../crm/crm.service.js';

function mapPaymentRecordDto(p: PaymentDocument): OrderPaymentRecordDto {
  return {
    id: String(p._id),
    invoiceNumber: p.invoiceNumber ?? null,
    type: p.type,
    currency: p.currency,
    amount: p.amount,
    paidAmount: p.paidAmount,
    dueDate: p.dueDate ? p.dueDate.toISOString() : null,
    paidAt: p.paidAt ? p.paidAt.toISOString() : null,
    method: p.method,
    reference: p.reference,
    status: p.status,
    verified: Boolean(p.verified),
    verifiedByName: p.verifiedByName ?? null,
    verifiedAt: p.verifiedAt ? p.verifiedAt.toISOString() : null,
    notes: p.notes,
    createdAt: ((p.get('createdAt') as Date | undefined) ?? new Date()).toISOString(),
  };
}

function mapDocumentRefDto(d: TradeDocument): OrderDocumentRefDto {
  return {
    id: String(d._id),
    title: d.title,
    category: d.category,
    visibility: d.visibility,
    originalFilename: d.originalFilename,
    mimeType: d.mimeType,
    sizeBytes: d.sizeBytes,
    createdAt: ((d.get('createdAt') as Date | undefined) ?? new Date()).toISOString(),
  };
}

function computeVerifiedPaymentSummary(
  totalOrderValue: number,
  payments: PaymentDocument[],
): OrderPaymentSummaryDto {
  let verifiedCredits = 0;
  let verifiedDebits = 0;
  let verifiedPaymentCount = 0;
  let lastPaymentAt: Date | null = null;

  for (const p of payments) {
    if (!p.verified || p.status === 'cancelled') continue;
    if (p.type === 'refund') {
      verifiedDebits += Number(p.paidAmount) || 0;
    } else {
      verifiedCredits += Number(p.paidAmount) || 0;
      verifiedPaymentCount += 1;
      const dt = p.paidAt ?? p.verifiedAt ?? (p.get('createdAt') as Date | undefined) ?? null;
      if (dt && (!lastPaymentAt || dt > lastPaymentAt)) {
        lastPaymentAt = dt;
      }
    }
  }

  const totalPaid = roundCurrency(Math.max(0, verifiedCredits - verifiedDebits));
  const outstandingAmount = roundCurrency(Math.max(0, totalOrderValue - totalPaid));
  const paymentStatus: PaymentStatus =
    totalPaid <= 0 ? 'pending' : outstandingAmount <= 0 ? 'paid' : 'partial';

  return {
    totalOrderValue: roundCurrency(totalOrderValue),
    totalPaid,
    outstandingAmount,
    paymentStatus,
    verifiedPaymentCount,
    lastPaymentAt: lastPaymentAt ? lastPaymentAt.toISOString() : null,
  };
}

function mapOrderDto(
  doc: OrderDocument,
  payments: PaymentDocument[] = [],
  documents: TradeDocument[] = [],
  includeInternal = true,
): OrderDto {
  const buyerObj = doc.buyerId as unknown as {
    _id?: unknown;
    companyName?: string;
    primaryEmail?: string;
    country?: string;
    phone?: string;
    address?: string;
    city?: string;
  } | null;
  const quoteObj = doc.quotationId as unknown as {
    _id?: unknown;
    quoteNumber?: string;
    revisionNumber?: number;
  } | null;
  const rfqObj = doc.rfqId as unknown as {
    _id?: unknown;
    rfqNumber?: string;
  } | null;
  const enquiryObj = doc.enquiryId as unknown as {
    _id?: unknown;
    referenceCode?: string;
  } | null;
  const assigneeObj = doc.assignedTo as unknown as {
    _id?: unknown;
    fullName?: string;
    email?: string;
  } | null;

  const snap = doc.commercialSnapshot;
  const snapshotDto: OrderCommercialSnapshotDto = {
    quoteNumber: snap?.quoteNumber ?? quoteObj?.quoteNumber ?? null,
    acceptedRevisionNumber:
      snap?.acceptedRevisionNumber ?? doc.quotationRevisionNumber ?? null,
    capturedAt: snap?.capturedAt
      ? snap.capturedAt.toISOString()
      : ((doc.get('createdAt') as Date | undefined) ?? new Date()).toISOString(),
    items: (snap?.items ?? doc.items ?? []).map((it) => ({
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
    subtotal: snap?.subtotal ?? doc.subtotal ?? 0,
    packagingCharges: snap?.packagingCharges ?? doc.packagingCharges ?? 0,
    freightCharges: snap?.freightCharges ?? doc.freightCharges ?? 0,
    insuranceCharges: snap?.insuranceCharges ?? doc.insuranceCharges ?? 0,
    otherCharges: (snap?.otherCharges ?? doc.otherCharges ?? []).map((c) => ({
      label: c.label,
      amount: c.amount,
    })),
    chargesTotal: snap?.chargesTotal ?? doc.chargesTotal ?? 0,
    totalAmount: snap?.totalAmount ?? doc.totalAmount,
    currency: snap?.currency ?? doc.currency,
    incoterm: snap?.incoterm ?? doc.incoterm,
    portOfLoading: snap?.portOfLoading ?? doc.portOfLoading,
    destinationPort: snap?.destinationPort ?? doc.destinationPort,
    destinationCountry: snap?.destinationCountry ?? doc.destinationCountry ?? '',
    paymentTerms: snap?.paymentTerms ?? doc.paymentTerms,
    deliveryTerms: snap?.deliveryTerms ?? doc.deliveryTerms,
  };

  const visibleDocs = includeInternal
    ? documents
    : documents.filter((d) => d.visibility === 'buyer_authorized');

  const paymentSummary: OrderPaymentSummaryDto =
    payments.length > 0
      ? computeVerifiedPaymentSummary(doc.totalAmount, payments)
      : {
          totalOrderValue: roundCurrency(doc.totalAmount),
          totalPaid: roundCurrency(doc.paymentSummary?.totalPaid ?? 0),
          outstandingAmount: roundCurrency(
            doc.paymentSummary?.outstandingAmount ?? doc.totalAmount,
          ),
          paymentStatus: doc.paymentStatus,
          verifiedPaymentCount: doc.paymentSummary?.verifiedPaymentCount ?? 0,
          lastPaymentAt: doc.paymentSummary?.lastPaymentAt
            ? doc.paymentSummary.lastPaymentAt.toISOString()
            : null,
        };

  return {
    id: String(doc._id),
    orderNumber: doc.orderNumber,
    source: doc.source ?? 'quotation_conversion',
    orderDate: (doc.orderDate ?? new Date()).toISOString(),
    expectedDeliveryDate: doc.expectedDeliveryDate
      ? doc.expectedDeliveryDate.toISOString()
      : null,
    buyer:
      buyerObj && buyerObj.companyName
        ? {
            id: String(buyerObj._id),
            companyName: buyerObj.companyName,
            primaryEmail: buyerObj.primaryEmail ?? '',
            country: buyerObj.country ?? '',
            phone: buyerObj.phone,
            address: buyerObj.address,
            city: buyerObj.city,
          }
        : {
            id: String(doc.buyerId),
            companyName: '',
            primaryEmail: '',
            country: doc.destinationCountry ?? '',
          },
    quotation:
      quoteObj && quoteObj.quoteNumber
        ? {
            id: String(quoteObj._id),
            quoteNumber: quoteObj.quoteNumber,
            revisionNumber: doc.quotationRevisionNumber ?? quoteObj.revisionNumber ?? 1,
          }
        : doc.quotationId
          ? {
              id: String(doc.quotationId),
              quoteNumber: snap?.quoteNumber ?? '',
              revisionNumber: doc.quotationRevisionNumber ?? 1,
            }
          : null,
    rfq:
      rfqObj && rfqObj.rfqNumber
        ? { id: String(rfqObj._id), rfqNumber: rfqObj.rfqNumber }
        : null,
    enquiry:
      enquiryObj && enquiryObj.referenceCode
        ? { id: String(enquiryObj._id), referenceCode: enquiryObj.referenceCode }
        : null,
    commercialSnapshot: snapshotDto,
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
    subtotal: doc.subtotal ?? 0,
    packagingCharges: doc.packagingCharges ?? 0,
    freightCharges: doc.freightCharges ?? 0,
    insuranceCharges: doc.insuranceCharges ?? 0,
    otherCharges: (doc.otherCharges ?? []).map((c) => ({ label: c.label, amount: c.amount })),
    chargesTotal: doc.chargesTotal ?? 0,
    totalAmount: doc.totalAmount,
    currency: doc.currency,
    incoterm: doc.incoterm,
    portOfLoading: doc.portOfLoading,
    destinationPort: doc.destinationPort,
    destinationCountry: doc.destinationCountry || (buyerObj?.country ?? ''),
    paymentTerms: doc.paymentTerms,
    deliveryTerms: doc.deliveryTerms,
    poReference: doc.poReference,
    proformaInvoiceRef: doc.proformaInvoiceRef,
    invoiceReference: doc.invoiceReference,
    paymentStatus: paymentSummary.paymentStatus,
    orderStatus: doc.orderStatus,
    paymentSummary,
    payments: payments.map(mapPaymentRecordDto),
    assignedTo:
      assigneeObj && assigneeObj.email
        ? {
            id: String(assigneeObj._id),
            fullName: assigneeObj.fullName ?? assigneeObj.email,
            email: assigneeObj.email,
          }
        : null,
    pdfDocumentId: doc.pdfDocumentId ? String(doc.pdfDocumentId) : null,
    documents: visibleDocs.map(mapDocumentRefDto),
    internalNotes: includeInternal
      ? (doc.internalNotes ?? []).map((n) => ({
          authorId: String(n.authorId),
          authorName: n.authorName,
          note: n.note,
          createdAt: n.createdAt ? n.createdAt.toISOString() : new Date().toISOString(),
        }))
      : [],
    statusHistory: (doc.statusHistory ?? []).map((s) => ({
      previousStatus: s.previousStatus ?? null,
      status: s.status,
      note: s.note,
      changedByUserId: s.changedBy ? String(s.changedBy) : null,
      changedByName: s.changedByName ?? 'JD Enterprises Team',
      changedAt: s.changedAt ? s.changedAt.toISOString() : new Date().toISOString(),
    })),
    activities: includeInternal
      ? (doc.activities ?? []).map((a, idx) => ({
          id: `ord-act-${String(doc._id)}-${idx}`,
          eventType: a.eventType,
          summary: a.summary,
          actorUserId: a.actorUserId ? String(a.actorUserId) : null,
          actorName: a.actorName ?? null,
          actorEmail: a.actorEmail ?? null,
          metadata: a.metadata,
          createdAt: a.createdAt ? a.createdAt.toISOString() : new Date().toISOString(),
        }))
      : [],
    confirmedAt: doc.confirmedAt ? doc.confirmedAt.toISOString() : null,
    deliveredAt: doc.deliveredAt ? doc.deliveredAt.toISOString() : null,
    completedAt: doc.completedAt ? doc.completedAt.toISOString() : null,
    cancelledAt: doc.cancelledAt ? doc.cancelledAt.toISOString() : null,
    cancellationReason: doc.cancellationReason,
    createdAt: ((doc.get('createdAt') as Date | undefined) ?? new Date()).toISOString(),
    updatedAt: ((doc.get('updatedAt') as Date | undefined) ?? new Date()).toISOString(),
  };
}

export class OrderService {
  private readonly pdfService: OrderPdfService;
  private readonly notifications: OrderNotificationsService;

  constructor(
    private readonly env: AppEnv,
    emailService: EmailService,
    private readonly storage: StorageService,
  ) {
    this.pdfService = new OrderPdfService(storage);
    this.notifications = new OrderNotificationsService(env, emailService);
  }

  private async generateOrderNumber(): Promise<string> {
    const year = new Date().getUTCFullYear();
    const prefix = `JDE-ORD-${year}-`;
    const latest = await OrderModel.findOne({
      orderNumber: new RegExp(`^${prefix}\\d+$`),
    })
      .sort({ orderNumber: -1 })
      .select('orderNumber')
      .lean();

    let nextSeq = 1;
    if (latest?.orderNumber) {
      const tail = Number.parseInt(latest.orderNumber.replace(prefix, ''), 10);
      if (Number.isFinite(tail)) {
        nextSeq = tail + 1;
      }
    }
    return `${prefix}${String(nextSeq).padStart(4, '0')}`;
  }

  private async resolveBuyerUsers(buyerId: string): Promise<Array<{ id: string; email: string }>> {
    const users = await UserModel.find({
      buyerId,
      status: 'active',
    })
      .select('email')
      .lean();
    return users.map((u) => ({ id: String(u._id), email: u.email }));
  }

  private async loadPopulatedOrder(id: string): Promise<OrderDocument> {
    const doc = await OrderModel.findById(id)
      .populate('buyerId', 'companyName primaryEmail country phone address city')
      .populate('quotationId', 'quoteNumber revisionNumber')
      .populate('rfqId', 'rfqNumber')
      .populate('enquiryId', 'referenceCode')
      .populate('assignedTo', 'fullName email');

    if (!doc) {
      throw new AppError(404, 'ORDER_NOT_FOUND', 'Export order not found');
    }
    return doc;
  }

  private async enrichOrderDto(
    doc: OrderDocument,
    includeInternal = true,
  ): Promise<OrderDto> {
    const [payments, docs] = await Promise.all([
      PaymentModel.find({ orderId: doc._id }).sort({ createdAt: -1 }),
      DocumentModel.find({ orderId: doc._id }).sort({ createdAt: -1 }),
    ]);
    return mapOrderDto(doc, payments, docs, includeInternal);
  }

  private async appendBuyerActivity(
    buyer: BuyerDocument,
    eventType: string,
    summary: string,
    actor: CrmActor,
    metadata?: Record<string, unknown>,
  ): Promise<void> {
    buyer.activities.push({
      eventType,
      summary,
      actorUserId: (actor.userId as never) ?? null,
      actorName: actor.fullName ?? null,
      actorEmail: actor.email ?? null,
      metadata,
      createdAt: new Date(),
    });
    await buyer.save();
  }

  async convertQuotationToOrder(
    quotationId: string,
    input: OrderConvertFromQuotationInput,
    actor: CrmActor,
  ): Promise<OrderDto> {
    if (!actor.userId) {
      throw new AppError(401, 'UNAUTHORIZED', 'Authenticated user required');
    }

    const quotation = await QuotationModel.findById(quotationId)
      .populate('buyerId', 'companyName primaryEmail country phone address city');
    if (!quotation) {
      throw new AppError(404, 'QUOTATION_NOT_FOUND', 'Quotation not found');
    }
    if (quotation.status !== 'accepted') {
      throw new AppError(
        400,
        'QUOTATION_NOT_ACCEPTED',
        `Only accepted quotations can be converted into orders (current status: ${quotation.status}).`,
      );
    }

    const existingOrder = await OrderModel.findOne({ quotationId: quotation._id }).select('orderNumber');
    if (existingOrder) {
      throw new AppError(
        409,
        'ORDER_ALREADY_EXISTS',
        `Quotation ${quotation.quoteNumber} has already been converted into order ${existingOrder.orderNumber}.`,
      );
    }

    const buyer = await BuyerModel.findById(quotation.buyerId);
    if (!buyer) {
      throw new AppError(404, 'BUYER_NOT_FOUND', 'Linked buyer profile not found');
    }

    // Use accepted revision snapshot to guarantee exact agreed terms
    const acceptedRev =
      quotation.revisions.find((r) => r.revisionNumber === quotation.revisionNumber) ??
      quotation.revisions[quotation.revisions.length - 1];

    const sourceItems = acceptedRev ? acceptedRev.items : quotation.items;
    const totals = calculateQuotationTotals({
      items: sourceItems.map((it) => ({
        productId: it.productId ? String(it.productId) : null,
        productName: it.productName,
        grade: it.grade,
        specifications: it.specifications,
        packaging: it.packaging,
        quantity: it.quantity,
        unit: it.unit,
        unitPrice: it.unitPrice,
      })),
      packagingCharges: acceptedRev?.packagingCharges ?? quotation.packagingCharges ?? 0,
      freightCharges: acceptedRev?.freightCharges ?? quotation.freightCharges ?? 0,
      insuranceCharges: acceptedRev?.insuranceCharges ?? quotation.insuranceCharges ?? 0,
      otherCharges: (acceptedRev?.otherCharges ?? quotation.otherCharges ?? []).map((c) => ({
        label: c.label,
        amount: c.amount,
      })),
    });

    const currency = acceptedRev?.currency ?? quotation.currency;
    const incoterm = acceptedRev?.incoterm ?? quotation.incoterm;
    const portOfLoading = acceptedRev?.portOfLoading ?? quotation.portOfLoading;
    const destinationPort = acceptedRev?.destinationPort ?? quotation.destinationPort;
    const paymentTerms = acceptedRev?.paymentTerms ?? quotation.paymentTerms;
    const destinationCountry = buyer.country ?? '';

    const now = new Date();
    const orderNumber = await this.generateOrderNumber();
    const actorName = actor.fullName ?? actor.email ?? 'JD Enterprises Admin';

    const snapshot = {
      quoteNumber: quotation.quoteNumber,
      acceptedRevisionNumber: quotation.revisionNumber,
      capturedAt: now,
      items: totals.items as never,
      subtotal: totals.subtotal,
      packagingCharges: totals.packagingCharges,
      freightCharges: totals.freightCharges,
      insuranceCharges: totals.insuranceCharges,
      otherCharges: totals.otherCharges,
      chargesTotal: totals.chargesTotal,
      totalAmount: totals.totalAmount,
      currency,
      incoterm,
      portOfLoading,
      destinationPort,
      destinationCountry,
      paymentTerms,
      deliveryTerms: input.deliveryTerms?.trim() || undefined,
    };

    const created = await OrderModel.create({
      orderNumber,
      source: 'quotation_conversion',
      quotationId: quotation._id,
      quotationRevisionNumber: quotation.revisionNumber,
      rfqId: quotation.rfqId ?? null,
      enquiryId: quotation.enquiryId ?? null,
      buyerId: buyer._id,
      orderDate: now,
      expectedDeliveryDate: input.expectedDeliveryDate
        ? new Date(input.expectedDeliveryDate)
        : null,
      commercialSnapshot: snapshot,
      items: totals.items as never,
      subtotal: totals.subtotal,
      packagingCharges: totals.packagingCharges,
      freightCharges: totals.freightCharges,
      insuranceCharges: totals.insuranceCharges,
      otherCharges: totals.otherCharges,
      chargesTotal: totals.chargesTotal,
      currency,
      totalAmount: totals.totalAmount,
      incoterm,
      portOfLoading,
      destinationPort,
      destinationCountry,
      paymentTerms,
      deliveryTerms: input.deliveryTerms?.trim() || undefined,
      poReference: input.poReference?.trim() || undefined,
      proformaInvoiceRef: input.proformaInvoiceRef?.trim() || undefined,
      invoiceReference: input.invoiceReference?.trim() || undefined,
      paymentStatus: 'pending',
      paymentSummary: {
        totalPaid: 0,
        outstandingAmount: totals.totalAmount,
        verifiedPaymentCount: 0,
        lastPaymentAt: null,
      },
      orderStatus: input.initialStatus,
      assignedTo: (input.assignedTo as never) ?? null,
      internalNotes: input.internalNote
        ? [
            {
              authorId: actor.userId as never,
              authorName: actorName,
              note: input.internalNote.trim(),
              createdAt: now,
            },
          ]
        : [],
      statusHistory: [
        {
          previousStatus: null,
          status: input.initialStatus,
          note: `Converted from accepted quotation ${quotation.quoteNumber} (Rev #${quotation.revisionNumber})`,
          changedBy: actor.userId as never,
          changedByName: actorName,
          changedAt: now,
        },
      ],
      activities: [
        {
          eventType: 'order_created_from_quotation',
          summary: `Order ${orderNumber} created from ${quotation.quoteNumber} (Rev #${quotation.revisionNumber}) totaling ${formatCurrencyAmount(totals.totalAmount, currency)}`,
          actorUserId: actor.userId as never,
          actorEmail: actor.email ?? null,
          actorName,
          metadata: {
            quotationId: String(quotation._id),
            quoteNumber: quotation.quoteNumber,
            revisionNumber: quotation.revisionNumber,
            totalAmount: totals.totalAmount,
            currency,
          },
          createdAt: now,
        },
      ],
      confirmedAt: input.initialStatus === 'confirmed' ? now : null,
      createdBy: actor.userId as never,
      updatedBy: actor.userId as never,
    });

    quotation.activities.push({
      eventType: 'quotation_converted_to_order',
      summary: `Converted accepted quotation into Order ${orderNumber}`,
      actorUserId: actor.userId as never,
      actorEmail: actor.email ?? null,
      actorName,
      metadata: { orderId: String(created._id), orderNumber },
      createdAt: now,
    });
    await quotation.save();

    await this.appendBuyerActivity(
      buyer,
      'order_created',
      `Export Order ${orderNumber} (${formatCurrencyAmount(totals.totalAmount, currency)}) created from ${quotation.quoteNumber}`,
      actor,
      { orderId: String(created._id), orderNumber },
    );

    const buyerUsers = await this.resolveBuyerUsers(String(buyer._id));
    await this.notifications.notifyOrderCreated({
      orderId: String(created._id),
      orderNumber,
      orderStatus: created.orderStatus,
      buyerId: String(buyer._id),
      buyerCompany: buyer.companyName,
      buyerEmail: buyer.primaryEmail,
      buyerUserIds: buyerUsers,
      totalDisplay: formatCurrencyAmount(totals.totalAmount, currency),
      incoterm,
      destination: `${destinationPort}, ${destinationCountry || buyer.country}`,
      quoteNumber: quotation.quoteNumber,
    });

    const populated = await this.loadPopulatedOrder(String(created._id));
    return this.enrichOrderDto(populated, true);
  }

  async createManualOrder(
    input: OrderCreateManualInput,
    actor: CrmActor,
  ): Promise<OrderDto> {
    if (!actor.userId) {
      throw new AppError(401, 'UNAUTHORIZED', 'Authenticated user required');
    }

    const buyer = await BuyerModel.findById(input.buyerId);
    if (!buyer || buyer.archivedAt) {
      throw new AppError(404, 'BUYER_NOT_FOUND', 'Buyer profile not found');
    }

    const totals = calculateQuotationTotals({
      items: input.items,
      packagingCharges: input.packagingCharges,
      freightCharges: input.freightCharges,
      insuranceCharges: input.insuranceCharges,
      otherCharges: input.otherCharges,
    });

    const now = new Date();
    const orderDate = input.orderDate ? new Date(input.orderDate) : now;
    const orderNumber = await this.generateOrderNumber();
    const actorName = actor.fullName ?? actor.email ?? 'JD Enterprises Admin';

    const snapshot = {
      quoteNumber: null,
      acceptedRevisionNumber: null,
      capturedAt: now,
      items: totals.items as never,
      subtotal: totals.subtotal,
      packagingCharges: totals.packagingCharges,
      freightCharges: totals.freightCharges,
      insuranceCharges: totals.insuranceCharges,
      otherCharges: totals.otherCharges,
      chargesTotal: totals.chargesTotal,
      totalAmount: totals.totalAmount,
      currency: input.currency,
      incoterm: input.incoterm,
      portOfLoading: input.portOfLoading,
      destinationPort: input.destinationPort,
      destinationCountry: input.destinationCountry,
      paymentTerms: input.paymentTerms,
      deliveryTerms: input.deliveryTerms?.trim() || undefined,
    };

    const created = await OrderModel.create({
      orderNumber,
      source: 'manual_admin',
      quotationId: null,
      quotationRevisionNumber: null,
      rfqId: (input.rfqId as never) ?? null,
      enquiryId: (input.enquiryId as never) ?? null,
      buyerId: buyer._id,
      orderDate,
      expectedDeliveryDate: input.expectedDeliveryDate
        ? new Date(input.expectedDeliveryDate)
        : null,
      commercialSnapshot: snapshot,
      items: totals.items as never,
      subtotal: totals.subtotal,
      packagingCharges: totals.packagingCharges,
      freightCharges: totals.freightCharges,
      insuranceCharges: totals.insuranceCharges,
      otherCharges: totals.otherCharges,
      chargesTotal: totals.chargesTotal,
      currency: input.currency,
      totalAmount: totals.totalAmount,
      incoterm: input.incoterm,
      portOfLoading: input.portOfLoading,
      destinationPort: input.destinationPort,
      destinationCountry: input.destinationCountry,
      paymentTerms: input.paymentTerms,
      deliveryTerms: input.deliveryTerms?.trim() || undefined,
      poReference: input.poReference?.trim() || undefined,
      proformaInvoiceRef: input.proformaInvoiceRef?.trim() || undefined,
      invoiceReference: input.invoiceReference?.trim() || undefined,
      paymentStatus: 'pending',
      paymentSummary: {
        totalPaid: 0,
        outstandingAmount: totals.totalAmount,
        verifiedPaymentCount: 0,
        lastPaymentAt: null,
      },
      orderStatus: input.initialStatus,
      assignedTo: (input.assignedTo as never) ?? null,
      internalNotes: input.internalNote
        ? [
            {
              authorId: actor.userId as never,
              authorName: actorName,
              note: input.internalNote.trim(),
              createdAt: now,
            },
          ]
        : [],
      statusHistory: [
        {
          previousStatus: null,
          status: input.initialStatus,
          note: 'Manual export order created',
          changedBy: actor.userId as never,
          changedByName: actorName,
          changedAt: now,
        },
      ],
      activities: [
        {
          eventType: 'order_created_manual',
          summary: `Manual Order ${orderNumber} created for ${buyer.companyName} (${formatCurrencyAmount(totals.totalAmount, input.currency)})`,
          actorUserId: actor.userId as never,
          actorEmail: actor.email ?? null,
          actorName,
          metadata: { totalAmount: totals.totalAmount, currency: input.currency },
          createdAt: now,
        },
      ],
      confirmedAt: input.initialStatus === 'confirmed' ? now : null,
      createdBy: actor.userId as never,
      updatedBy: actor.userId as never,
    });

    await this.appendBuyerActivity(
      buyer,
      'order_created',
      `Export Order ${orderNumber} (${formatCurrencyAmount(totals.totalAmount, input.currency)}) created`,
      actor,
      { orderId: String(created._id), orderNumber },
    );

    const buyerUsers = await this.resolveBuyerUsers(String(buyer._id));
    await this.notifications.notifyOrderCreated({
      orderId: String(created._id),
      orderNumber,
      orderStatus: created.orderStatus,
      buyerId: String(buyer._id),
      buyerCompany: buyer.companyName,
      buyerEmail: buyer.primaryEmail,
      buyerUserIds: buyerUsers,
      totalDisplay: formatCurrencyAmount(totals.totalAmount, input.currency),
      incoterm: input.incoterm,
      destination: `${input.destinationPort}, ${input.destinationCountry}`,
      quoteNumber: null,
    });

    const populated = await this.loadPopulatedOrder(String(created._id));
    return this.enrichOrderDto(populated, true);
  }

  private async queryMatchingOrders(
    filters: Partial<OrderQueryInput>,
    buyerScopeId?: string,
  ): Promise<OrderDocument[]> {
    const query: Record<string, unknown> = {};
    if (buyerScopeId) {
      query.buyerId = buyerScopeId;
    } else if (filters.buyerId) {
      query.buyerId = filters.buyerId;
    }
    if (filters.status && filters.status !== 'all') {
      query.orderStatus = filters.status;
    }
    if (filters.paymentStatus && filters.paymentStatus !== 'all') {
      query.paymentStatus = filters.paymentStatus;
    }
    if (filters.currency && filters.currency !== 'all') {
      query.currency = filters.currency;
    }
    if (filters.assignedTo) {
      query.assignedTo = filters.assignedTo;
    }

    const sortField = filters.sortBy ?? 'createdAt';
    const sortDir = filters.sortOrder === 'asc' ? 1 : -1;

    const rows = await OrderModel.find(query)
      .populate('buyerId', 'companyName primaryEmail country phone address city')
      .populate('quotationId', 'quoteNumber revisionNumber')
      .populate('rfqId', 'rfqNumber')
      .populate('enquiryId', 'referenceCode')
      .populate('assignedTo', 'fullName email')
      .sort({ [sortField]: sortDir, _id: -1 });

    const fromMs = filters.dateFrom ? new Date(filters.dateFrom).getTime() : null;
    const toMs = filters.dateTo ? new Date(filters.dateTo).getTime() : null;
    const searchLower = filters.search?.trim().toLowerCase() ?? '';
    const countryLower = filters.country?.trim().toLowerCase() ?? '';
    const productLower = filters.product?.trim().toLowerCase() ?? '';

    return rows.filter((doc) => {
      if (buyerScopeId && doc.orderStatus === 'draft') {
        return false;
      }

      const orderMs = (doc.orderDate ?? (doc.get('createdAt') as Date | undefined) ?? new Date()).getTime();
      if (fromMs !== null && orderMs < fromMs) return false;
      if (toMs !== null && orderMs > toMs) return false;

      const buyerObj = doc.buyerId as unknown as {
        companyName?: string;
        primaryEmail?: string;
        country?: string;
      } | null;
      const quoteObj = doc.quotationId as unknown as { quoteNumber?: string } | null;

      if (countryLower) {
        const ordCountry = (doc.destinationCountry || buyerObj?.country || '').toLowerCase();
        if (!ordCountry.includes(countryLower)) return false;
      }

      if (productLower) {
        const matchesProduct = (doc.items ?? []).some(
          (it) =>
            it.productName.toLowerCase().includes(productLower) ||
            it.grade.toLowerCase().includes(productLower),
        );
        if (!matchesProduct) return false;
      }

      if (searchLower) {
        const haystack = [
          doc.orderNumber,
          doc.poReference ?? '',
          doc.proformaInvoiceRef ?? '',
          doc.invoiceReference ?? '',
          quoteObj?.quoteNumber ?? '',
          buyerObj?.companyName ?? '',
          buyerObj?.primaryEmail ?? '',
          doc.destinationPort,
          doc.destinationCountry,
          ...doc.items.map((it) => `${it.productName} ${it.grade}`),
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(searchLower)) return false;
      }

      return true;
    });
  }

  async listOrders(
    query: OrderQueryInput,
    options?: { buyerScopeId?: string },
  ): Promise<{
    items: OrderDto[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }> {
    const filtered = await this.queryMatchingOrders(query, options?.buyerScopeId);
    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / query.limit));
    const start = (query.page - 1) * query.limit;
    const slice = filtered.slice(start, start + query.limit);

    const includeInternal = !options?.buyerScopeId;
    const items = await Promise.all(
      slice.map((doc) => this.enrichOrderDto(doc, includeInternal)),
    );

    return {
      items,
      total,
      page: query.page,
      limit: query.limit,
      totalPages,
    };
  }

  async getOrderById(id: string, buyerScopeId?: string): Promise<OrderDto> {
    const doc = await this.loadPopulatedOrder(id);
    if (buyerScopeId) {
      const buyerRef = (doc.buyerId as unknown as { _id?: unknown })?._id ?? doc.buyerId;
      if (String(buyerRef) !== buyerScopeId) {
        throw new AppError(403, 'FORBIDDEN', 'You can only view your own company orders');
      }
      if (doc.orderStatus === 'draft') {
        throw new AppError(404, 'ORDER_NOT_FOUND', 'Order is not available in buyer portal');
      }
    }
    return this.enrichOrderDto(doc, !buyerScopeId);
  }

  async updateOrderMetadata(
    id: string,
    input: OrderUpdateInput,
    actor: CrmActor,
  ): Promise<OrderDto> {
    const doc = await this.loadPopulatedOrder(id);
    const changes: Record<string, unknown> = {};

    if (input.poReference !== undefined) {
      doc.poReference = input.poReference.trim() || undefined;
      changes.poReference = doc.poReference;
    }
    if (input.proformaInvoiceRef !== undefined) {
      doc.proformaInvoiceRef = input.proformaInvoiceRef.trim() || undefined;
      changes.proformaInvoiceRef = doc.proformaInvoiceRef;
    }
    if (input.invoiceReference !== undefined) {
      doc.invoiceReference = input.invoiceReference.trim() || undefined;
      changes.invoiceReference = doc.invoiceReference;
    }
    if (input.deliveryTerms !== undefined) {
      doc.deliveryTerms = input.deliveryTerms.trim() || undefined;
      changes.deliveryTerms = doc.deliveryTerms;
    }
    if (input.expectedDeliveryDate !== undefined) {
      doc.expectedDeliveryDate = input.expectedDeliveryDate
        ? new Date(input.expectedDeliveryDate)
        : null;
      changes.expectedDeliveryDate = doc.expectedDeliveryDate?.toISOString() ?? null;
    }
    if (input.portOfLoading !== undefined) {
      doc.portOfLoading = input.portOfLoading.trim();
      changes.portOfLoading = doc.portOfLoading;
    }
    if (input.destinationPort !== undefined) {
      doc.destinationPort = input.destinationPort.trim();
      changes.destinationPort = doc.destinationPort;
    }
    if (input.destinationCountry !== undefined) {
      doc.destinationCountry = input.destinationCountry.trim();
      changes.destinationCountry = doc.destinationCountry;
    }

    doc.updatedBy = (actor.userId as never) ?? null;
    doc.activities.push({
      eventType: 'order_metadata_updated',
      summary: `Order commercial references / dispatch details updated (${Object.keys(changes).join(', ') || 'none'})`,
      actorUserId: (actor.userId as never) ?? null,
      actorEmail: actor.email ?? null,
      actorName: actor.fullName ?? actor.email ?? 'JD Enterprises Team',
      metadata: changes,
      createdAt: new Date(),
    });
    await doc.save();

    const reloaded = await this.loadPopulatedOrder(id);
    return this.enrichOrderDto(reloaded, true);
  }

  async updateOrderStatus(
    id: string,
    input: OrderStatusUpdateInput,
    actor: CrmActor,
  ): Promise<OrderDto> {
    if (!actor.userId) {
      throw new AppError(401, 'UNAUTHORIZED', 'Authenticated user required');
    }

    const doc = await this.loadPopulatedOrder(id);
    const prev = doc.orderStatus;
    const next = input.status;

    if (!isValidOrderStatusTransition(prev, next)) {
      throw new AppError(
        400,
        'INVALID_STATUS_TRANSITION',
        `Cannot transition order status from "${ORDER_STATUS_LABELS[prev]}" directly to "${ORDER_STATUS_LABELS[next]}".`,
      );
    }

    if (prev === next) {
      return this.enrichOrderDto(doc, true);
    }

    const now = new Date();
    const actorName = actor.fullName ?? actor.email ?? 'JD Enterprises Team';

    doc.orderStatus = next;
    doc.updatedBy = actor.userId as never;
    if (next === 'confirmed' && !doc.confirmedAt) {
      doc.confirmedAt = now;
    }
    if (next === 'delivered' && !doc.deliveredAt) {
      doc.deliveredAt = now;
    }
    if (next === 'completed' && !doc.completedAt) {
      doc.completedAt = now;
    }
    if (next === 'cancelled') {
      doc.cancelledAt = now;
      if (input.note) {
        doc.cancellationReason = input.note.trim();
      }
    }

    doc.statusHistory.push({
      previousStatus: prev,
      status: next,
      note: input.note?.trim(),
      changedBy: actor.userId as never,
      changedByName: actorName,
      changedAt: now,
    });

    doc.activities.push({
      eventType: 'order_status_changed',
      summary: `Order status changed from ${ORDER_STATUS_LABELS[prev]} to ${ORDER_STATUS_LABELS[next]}${input.note ? ` (${input.note.trim()})` : ''}`,
      actorUserId: actor.userId as never,
      actorEmail: actor.email ?? null,
      actorName,
      metadata: { from: prev, to: next },
      createdAt: now,
    });

    await doc.save();

    const buyer = await BuyerModel.findById(
      (doc.buyerId as unknown as { _id?: unknown })?._id ?? doc.buyerId,
    );
    if (buyer) {
      await this.appendBuyerActivity(
        buyer,
        'order_status_changed',
        `Order ${doc.orderNumber} updated to ${ORDER_STATUS_LABELS[next]}`,
        actor,
        { orderId: String(doc._id), from: prev, to: next },
      );

      const buyerUsers = await this.resolveBuyerUsers(String(buyer._id));
      await this.notifications.notifyOrderStatusChange({
        orderId: String(doc._id),
        orderNumber: doc.orderNumber,
        newStatus: next,
        buyerId: String(buyer._id),
        buyerCompany: buyer.companyName,
        buyerEmail: buyer.primaryEmail,
        buyerUserIds: buyerUsers,
        totalDisplay: formatCurrencyAmount(doc.totalAmount, doc.currency),
        note: input.note?.trim(),
      });
    }

    const reloaded = await this.loadPopulatedOrder(id);
    return this.enrichOrderDto(reloaded, true);
  }

  async assignOrder(
    id: string,
    input: OrderAssignInput,
    actor: CrmActor,
  ): Promise<OrderDto> {
    const doc = await this.loadPopulatedOrder(id);
    let assigneeName = 'Unassigned';

    if (input.assignedTo) {
      const staff = await UserModel.findById(input.assignedTo).select('fullName email status');
      if (!staff || staff.status !== 'active') {
        throw new AppError(404, 'STAFF_NOT_FOUND', 'Target staff account is not active');
      }
      assigneeName = staff.fullName || staff.email;
    }

    const now = new Date();
    const actorName = actor.fullName ?? actor.email ?? 'JD Enterprises Admin';
    doc.assignedTo = (input.assignedTo as never) ?? null;
    doc.updatedBy = (actor.userId as never) ?? null;
    doc.activities.push({
      eventType: 'order_assigned',
      summary: `Order assigned to ${assigneeName}${input.note ? ` — ${input.note.trim()}` : ''}`,
      actorUserId: (actor.userId as never) ?? null,
      actorEmail: actor.email ?? null,
      actorName,
      metadata: { assignedTo: input.assignedTo },
      createdAt: now,
    });
    await doc.save();

    const reloaded = await this.loadPopulatedOrder(id);
    return this.enrichOrderDto(reloaded, true);
  }

  async addInternalNote(
    id: string,
    input: OrderNoteInput,
    actor: CrmActor,
  ): Promise<OrderDto> {
    if (!actor.userId) {
      throw new AppError(401, 'UNAUTHORIZED', 'Authenticated user required');
    }

    const doc = await this.loadPopulatedOrder(id);
    const now = new Date();
    const actorName = actor.fullName ?? actor.email ?? 'JD Enterprises Staff';

    doc.internalNotes.push({
      authorId: actor.userId as never,
      authorName: actorName,
      note: input.note.trim(),
      createdAt: now,
    });
    doc.activities.push({
      eventType: 'order_internal_note',
      summary: `Internal note added by ${actorName}`,
      actorUserId: actor.userId as never,
      actorEmail: actor.email ?? null,
      actorName,
      createdAt: now,
    });
    await doc.save();

    const reloaded = await this.loadPopulatedOrder(id);
    return this.enrichOrderDto(reloaded, true);
  }

  async recordOrderPayment(
    orderId: string,
    input: OrderPaymentRecordInput,
    actor: CrmActor,
  ): Promise<OrderDto> {
    if (!actor.userId) {
      throw new AppError(401, 'UNAUTHORIZED', 'Authenticated user required');
    }

    const doc = await this.loadPopulatedOrder(orderId);
    const buyerId = (doc.buyerId as unknown as { _id?: unknown })?._id ?? doc.buyerId;
    const now = new Date();
    const actorName = actor.fullName ?? actor.email ?? 'Finance Officer';

    const paidAmount = roundCurrency(input.paidAmount);
    const amount = roundCurrency(input.amount);
    const recordStatus: PaymentStatus = !input.verified
      ? 'pending'
      : paidAmount >= amount
        ? 'paid'
        : paidAmount > 0
          ? 'partial'
          : 'pending';

    const createdPayment = await PaymentModel.create({
      invoiceNumber: input.invoiceNumber?.trim() || undefined,
      orderId: doc._id,
      buyerId,
      type: input.type,
      currency: doc.currency,
      amount,
      paidAmount,
      dueDate: input.dueDate ? new Date(input.dueDate) : null,
      paidAt: input.verified ? (input.paidAt ? new Date(input.paidAt) : now) : null,
      method: input.method?.trim() || undefined,
      reference: input.reference?.trim() || undefined,
      status: recordStatus,
      verified: Boolean(input.verified),
      verifiedBy: input.verified ? (actor.userId as never) : null,
      verifiedByName: input.verified ? actorName : null,
      verifiedAt: input.verified ? now : null,
      notes: input.notes?.trim() || undefined,
      recordedBy: actor.userId as never,
    });

    const allPayments = await PaymentModel.find({ orderId: doc._id }).sort({ createdAt: -1 });
    const summary = computeVerifiedPaymentSummary(doc.totalAmount, allPayments);

    doc.paymentStatus = summary.paymentStatus;
    doc.paymentSummary = {
      totalPaid: summary.totalPaid,
      outstandingAmount: summary.outstandingAmount,
      verifiedPaymentCount: summary.verifiedPaymentCount,
      lastPaymentAt: summary.lastPaymentAt ? new Date(summary.lastPaymentAt) : null,
    };

    if (
      input.verified &&
      doc.orderStatus === 'advance_payment_pending' &&
      summary.totalPaid > 0 &&
      summary.outstandingAmount > 0
    ) {
      const prevStatus = doc.orderStatus;
      doc.orderStatus = 'payment_partially_received';
      doc.statusHistory.push({
        previousStatus: prevStatus,
        status: 'payment_partially_received',
        note: `Verified ${input.type} payment of ${formatCurrencyAmount(paidAmount, doc.currency)} recorded`,
        changedBy: actor.userId as never,
        changedByName: actorName,
        changedAt: now,
      });
    }

    doc.activities.push({
      eventType: input.verified ? 'order_payment_verified' : 'order_payment_logged_unverified',
      summary: `${input.verified ? 'Verified' : 'Recorded pending'} ${input.type} entry of ${formatCurrencyAmount(paidAmount || amount, doc.currency)}${input.reference ? ` (Ref: ${input.reference.trim()})` : ''}`,
      actorUserId: actor.userId as never,
      actorEmail: actor.email ?? null,
      actorName,
      metadata: {
        paymentId: String(createdPayment._id),
        type: input.type,
        amount,
        paidAmount,
        verified: Boolean(input.verified),
        paymentStatus: summary.paymentStatus,
      },
      createdAt: now,
    });
    await doc.save();

    if (input.verified && paidAmount > 0 && input.type !== 'refund') {
      const buyer = await BuyerModel.findById(buyerId);
      if (buyer) {
        await this.appendBuyerActivity(
          buyer,
          'order_payment_received',
          `Verified payment of ${formatCurrencyAmount(paidAmount, doc.currency)} received for Order ${doc.orderNumber}`,
          actor,
          { orderId: String(doc._id), orderNumber: doc.orderNumber },
        );

        const buyerUsers = await this.resolveBuyerUsers(String(buyer._id));
        await this.notifications.notifyPaymentReceived({
          orderId: String(doc._id),
          orderNumber: doc.orderNumber,
          buyerId: String(buyer._id),
          buyerCompany: buyer.companyName,
          buyerEmail: buyer.primaryEmail,
          buyerUserIds: buyerUsers,
          paidAmountDisplay: formatCurrencyAmount(paidAmount, doc.currency),
          outstandingDisplay: formatCurrencyAmount(summary.outstandingAmount, doc.currency),
          paymentStatus: summary.paymentStatus,
          reference: input.reference?.trim(),
        });
      }
    }

    const reloaded = await this.loadPopulatedOrder(orderId);
    return this.enrichOrderDto(reloaded, true);
  }

  async verifyPaymentRecord(
    orderId: string,
    paymentId: string,
    actor: CrmActor,
  ): Promise<OrderDto> {
    if (!actor.userId) {
      throw new AppError(401, 'UNAUTHORIZED', 'Authenticated user required');
    }
    const doc = await this.loadPopulatedOrder(orderId);
    const payment = await PaymentModel.findOne({ _id: paymentId, orderId: doc._id });
    if (!payment) {
      throw new AppError(404, 'PAYMENT_NOT_FOUND', 'Payment record not found for this order');
    }
    if (payment.verified) {
      return this.enrichOrderDto(doc, true);
    }
    if (payment.paidAmount <= 0) {
      throw new AppError(
        400,
        'PAYMENT_AMOUNT_ZERO',
        'Cannot verify a payment entry whose paidAmount is 0.',
      );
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

    const allPayments = await PaymentModel.find({ orderId: doc._id }).sort({ createdAt: -1 });
    const summary = computeVerifiedPaymentSummary(doc.totalAmount, allPayments);

    doc.paymentStatus = summary.paymentStatus;
    doc.paymentSummary = {
      totalPaid: summary.totalPaid,
      outstandingAmount: summary.outstandingAmount,
      verifiedPaymentCount: summary.verifiedPaymentCount,
      lastPaymentAt: summary.lastPaymentAt ? new Date(summary.lastPaymentAt) : null,
    };
    doc.activities.push({
      eventType: 'order_payment_verified',
      summary: `Payment ${payment.invoiceNumber ?? String(payment._id)} (${formatCurrencyAmount(payment.paidAmount, doc.currency)}) verified by ${actorName}`,
      actorUserId: actor.userId as never,
      actorEmail: actor.email ?? null,
      actorName,
      createdAt: now,
    });
    await doc.save();

    const buyer = await BuyerModel.findById(
      (doc.buyerId as unknown as { _id?: unknown })?._id ?? doc.buyerId,
    );
    if (buyer && payment.type !== 'refund') {
      const buyerUsers = await this.resolveBuyerUsers(String(buyer._id));
      await this.notifications.notifyPaymentReceived({
        orderId: String(doc._id),
        orderNumber: doc.orderNumber,
        buyerId: String(buyer._id),
        buyerCompany: buyer.companyName,
        buyerEmail: buyer.primaryEmail,
        buyerUserIds: buyerUsers,
        paidAmountDisplay: formatCurrencyAmount(payment.paidAmount, doc.currency),
        outstandingDisplay: formatCurrencyAmount(summary.outstandingAmount, doc.currency),
        paymentStatus: summary.paymentStatus,
        reference: payment.reference,
      });
    }

    const reloaded = await this.loadPopulatedOrder(orderId);
    return this.enrichOrderDto(reloaded, true);
  }

  async generateAndStorePdf(
    id: string,
    actor: CrmActor,
  ): Promise<{ order: OrderDto; buffer: Buffer; filename: string; documentId: string }> {
    const doc = await this.loadPopulatedOrder(id);
    const payments = await PaymentModel.find({ orderId: doc._id }).sort({ createdAt: -1 });
    const summary = computeVerifiedPaymentSummary(doc.totalAmount, payments);
    const snap = doc.commercialSnapshot;

    const buyerObj = doc.buyerId as unknown as {
      _id: unknown;
      companyName?: string;
      primaryEmail?: string;
      phone?: string;
      country?: string;
      city?: string;
      address?: string;
    };

    const buffer = await this.pdfService.generateOrderConfirmationPdf({
      orderNumber: doc.orderNumber,
      orderStatus: doc.orderStatus,
      orderDate: doc.orderDate ?? new Date(),
      expectedDeliveryDate: doc.expectedDeliveryDate,
      quoteNumber: snap?.quoteNumber ?? null,
      acceptedRevisionNumber: snap?.acceptedRevisionNumber ?? doc.quotationRevisionNumber ?? null,
      poReference: doc.poReference,
      proformaInvoiceRef: doc.proformaInvoiceRef,
      invoiceReference: doc.invoiceReference,
      buyer: {
        companyName: buyerObj?.companyName ?? 'Valued Buyer',
        primaryEmail: buyerObj?.primaryEmail ?? '',
        phone: buyerObj?.phone,
        country: buyerObj?.country ?? doc.destinationCountry,
        city: buyerObj?.city,
        address: buyerObj?.address,
      },
      items: (snap?.items ?? doc.items).map((it) => ({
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
      currency: snap?.currency ?? doc.currency,
      subtotal: snap?.subtotal ?? doc.subtotal,
      packagingCharges: snap?.packagingCharges ?? doc.packagingCharges,
      freightCharges: snap?.freightCharges ?? doc.freightCharges,
      insuranceCharges: snap?.insuranceCharges ?? doc.insuranceCharges,
      otherCharges: (snap?.otherCharges ?? doc.otherCharges ?? []).map((c) => ({
        label: c.label,
        amount: c.amount,
      })),
      chargesTotal: snap?.chargesTotal ?? doc.chargesTotal,
      totalAmount: snap?.totalAmount ?? doc.totalAmount,
      totalPaid: summary.totalPaid,
      outstandingAmount: summary.outstandingAmount,
      paymentStatus: summary.paymentStatus,
      incoterm: snap?.incoterm ?? doc.incoterm,
      portOfLoading: snap?.portOfLoading ?? doc.portOfLoading,
      destinationPort: snap?.destinationPort ?? doc.destinationPort,
      destinationCountry: doc.destinationCountry || buyerObj?.country,
      paymentTerms: snap?.paymentTerms ?? doc.paymentTerms,
      deliveryTerms: doc.deliveryTerms ?? snap?.deliveryTerms,
    });

    const filename = `${doc.orderNumber}.pdf`;
    const saved = await this.storage.uploadObject({
      scope: 'private',
      folder: `orders/${doc.orderNumber.toLowerCase()}`,
      originalFilename: filename,
      buffer,
      contentType: 'application/pdf',
    });
    const checksum = crypto.createHash('sha256').update(buffer).digest('hex');

    const tradeDoc = await DocumentModel.create({
      title: `Order Confirmation ${doc.orderNumber}`,
      category: 'order_confirmation',
      visibility: 'buyer_authorized',
      buyerId: buyerObj?._id ?? doc.buyerId,
      orderId: doc._id,
      quotationId: doc.quotationId ?? null,
      rfqId: doc.rfqId ?? null,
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
      eventType: 'order_pdf_generated',
      summary: `Branded Order Confirmation PDF (${filename}) generated`,
      actorUserId: (actor.userId as never) ?? null,
      actorEmail: actor.email ?? null,
      actorName: actor.fullName ?? actor.email ?? 'JD Enterprises Team',
      metadata: { documentId: String(tradeDoc._id) },
      createdAt: new Date(),
    });
    await doc.save();

    const reloaded = await this.loadPopulatedOrder(id);
    return {
      order: await this.enrichOrderDto(reloaded, true),
      buffer,
      filename,
      documentId: String(tradeDoc._id),
    };
  }

  async getPdfDownloadForOrder(
    id: string,
    options: { buyerScopeId?: string; actor: CrmActor },
  ): Promise<{ buffer: Buffer; filename: string; documentId: string | null }> {
    const doc = await this.loadPopulatedOrder(id);
    if (options.buyerScopeId) {
      const buyerRef = (doc.buyerId as unknown as { _id?: unknown })?._id ?? doc.buyerId;
      if (String(buyerRef) !== options.buyerScopeId) {
        throw new AppError(403, 'FORBIDDEN', 'You can only download PDFs for your own orders');
      }
      if (doc.orderStatus === 'draft') {
        throw new AppError(404, 'ORDER_NOT_FOUND', 'Draft orders cannot be downloaded from portal');
      }
    }

    if (doc.pdfDocumentId) {
      const storedDoc = await DocumentModel.findById(doc.pdfDocumentId);
      if (storedDoc) {
        try {
          const obj = await this.storage.readPrivateObject(storedDoc.storageKey);
          return {
            buffer: obj.buffer,
            filename: storedDoc.originalFilename,
            documentId: String(storedDoc._id),
          };
        } catch {
          // Regenerate cleanly below if storage object is missing
        }
      }
    }

    const generated = await this.generateAndStorePdf(id, options.actor);
    return {
      buffer: generated.buffer,
      filename: generated.filename,
      documentId: generated.documentId,
    };
  }

  async uploadOrderDocument(params: {
    orderId: string;
    title: string;
    category: DocumentCategory;
    visibility: 'public' | 'admin_only' | 'buyer_authorized';
    file: Express.Multer.File;
    actor: CrmActor;
  }): Promise<OrderDto> {
    const doc = await this.loadPopulatedOrder(params.orderId);
    const buyerId = (doc.buyerId as unknown as { _id?: unknown })?._id ?? doc.buyerId;
    const saved = await this.storage.uploadObject({
      scope: 'private',
      folder: `orders/${doc.orderNumber.toLowerCase()}`,
      originalFilename: params.file.originalname,
      buffer: params.file.buffer,
      contentType: params.file.mimetype,
    });
    const checksum = crypto.createHash('sha256').update(params.file.buffer).digest('hex');

    const tradeDoc = await DocumentModel.create({
      title: params.title.trim(),
      category: params.category,
      visibility: params.visibility,
      buyerId,
      orderId: doc._id,
      quotationId: doc.quotationId ?? null,
      rfqId: doc.rfqId ?? null,
      storageDriver: saved.storageDriver,
      storageKey: saved.storageKey,
      originalFilename: params.file.originalname,
      mimeType: params.file.mimetype,
      sizeBytes: saved.sizeBytes,
      checksumSha256: checksum,
      checklistStatus: 'verified',
      uploadedBy: (params.actor.userId as never) ?? null,
    });

    doc.activities.push({
      eventType: 'order_document_uploaded',
      summary: `Uploaded order document "${params.title.trim()}" (${params.category})`,
      actorUserId: (params.actor.userId as never) ?? null,
      actorEmail: params.actor.email ?? null,
      actorName: params.actor.fullName ?? params.actor.email ?? 'JD Enterprises Team',
      metadata: {
        documentId: String(tradeDoc._id),
        category: params.category,
        visibility: params.visibility,
      },
      createdAt: new Date(),
    });
    await doc.save();

    const reloaded = await this.loadPopulatedOrder(params.orderId);
    return this.enrichOrderDto(reloaded, true);
  }

  async downloadOrderDocument(
    orderId: string,
    documentId: string,
    buyerScopeId?: string,
  ): Promise<{ buffer: Buffer; mimeType: string; filename: string }> {
    const doc = await this.loadPopulatedOrder(orderId);
    if (buyerScopeId) {
      const buyerRef = (doc.buyerId as unknown as { _id?: unknown })?._id ?? doc.buyerId;
      if (String(buyerRef) !== buyerScopeId) {
        throw new AppError(403, 'FORBIDDEN', 'You cannot access another buyer order document');
      }
      if (doc.orderStatus === 'draft') {
        throw new AppError(404, 'ORDER_NOT_FOUND', 'Order unavailable');
      }
    }

    const tradeDoc = await DocumentModel.findOne({ _id: documentId, orderId: doc._id });
    if (!tradeDoc) {
      throw new AppError(404, 'DOCUMENT_NOT_FOUND', 'Document not found for this order');
    }
    if (buyerScopeId && tradeDoc.visibility !== 'buyer_authorized') {
      throw new AppError(403, 'FORBIDDEN', 'This internal document is not authorized for buyer download');
    }

    const obj = await this.storage.readPrivateObject(tradeDoc.storageKey);
    return {
      buffer: obj.buffer,
      mimeType: tradeDoc.mimeType,
      filename: tradeDoc.originalFilename,
    };
  }

  async getDashboardKpis(filters: OrderDashboardQueryInput): Promise<OrderDashboardKpis> {
    const orders = await this.queryMatchingOrders({
      dateFrom: filters.dateFrom,
      dateTo: filters.dateTo,
      buyerId: filters.buyerId,
      product: filters.product,
      country: filters.country,
      currency: filters.currency,
      status: filters.status,
    });

    let confirmedOrders = 0;
    let advancePendingOrders = 0;
    let inExecutionOrders = 0;
    let readyForShipmentOrders = 0;
    let completedOrders = 0;
    let onHoldOrders = 0;
    let cancelledOrders = 0;

    const statusCounts = new Map<OrderStatus, number>();
    for (const s of ORDER_STATUSES) {
      statusCounts.set(s, 0);
    }

    const countryCounts = new Map<string, number>();
    const currencyAgg = new Map<
      CurrencyCode,
      { totalValue: number; paidValue: number; outstandingValue: number; orderCount: number }
    >();

    for (const ord of orders) {
      statusCounts.set(ord.orderStatus, (statusCounts.get(ord.orderStatus) ?? 0) + 1);

      if (ord.orderStatus === 'confirmed') confirmedOrders += 1;
      if (ord.orderStatus === 'advance_payment_pending') advancePendingOrders += 1;
      if (
        ord.orderStatus === 'procurement_in_progress' ||
        ord.orderStatus === 'quality_inspection' ||
        ord.orderStatus === 'payment_partially_received'
      ) {
        inExecutionOrders += 1;
      }
      if (
        ord.orderStatus === 'ready_for_shipment' ||
        ord.orderStatus === 'shipment_in_progress' ||
        ord.orderStatus === 'delivered'
      ) {
        readyForShipmentOrders += 1;
      }
      if (ord.orderStatus === 'completed') completedOrders += 1;
      if (ord.orderStatus === 'on_hold') onHoldOrders += 1;
      if (ord.orderStatus === 'cancelled') cancelledOrders += 1;

      const buyerObj = ord.buyerId as unknown as { country?: string } | null;
      const country = ord.destinationCountry || buyerObj?.country || 'Unspecified';
      countryCounts.set(country, (countryCounts.get(country) ?? 0) + 1);

      if (ord.orderStatus !== 'cancelled') {
        const cur = currencyAgg.get(ord.currency) ?? {
          totalValue: 0,
          paidValue: 0,
          outstandingValue: 0,
          orderCount: 0,
        };
        const paid = ord.paymentSummary?.totalPaid ?? 0;
        const outstanding = ord.paymentSummary?.outstandingAmount ?? ord.totalAmount;
        cur.totalValue = roundCurrency(cur.totalValue + ord.totalAmount);
        cur.paidValue = roundCurrency(cur.paidValue + paid);
        cur.outstandingValue = roundCurrency(cur.outstandingValue + outstanding);
        cur.orderCount += 1;
        currencyAgg.set(ord.currency, cur);
      }
    }

    return {
      totalOrders: orders.length,
      confirmedOrders,
      advancePendingOrders,
      inExecutionOrders,
      readyForShipmentOrders,
      completedOrders,
      onHoldOrders,
      cancelledOrders,
      totalValueByCurrency: Array.from(currencyAgg.entries()).map(([currency, stats]) => ({
        currency,
        ...stats,
      })),
      byStatus: ORDER_STATUSES.map((st) => ({
        status: st,
        label: ORDER_STATUS_LABELS[st],
        count: statusCounts.get(st) ?? 0,
      })),
      byCountry: Array.from(countryCounts.entries())
        .map(([country, count]) => ({ country, count }))
        .sort((a, b) => b.count - a.count),
    };
  }

  async exportOrders(
    query: OrderQueryInput,
    format: 'csv' | 'xlsx',
  ): Promise<{ buffer: Buffer; mimeType: string; filename: string }> {
    const rows = await this.queryMatchingOrders(query);
    const headers = [
      'Order Number',
      'Order Date',
      'Buyer Company',
      'Destination Country',
      'Destination Port',
      'Incoterms',
      'Quotation Ref',
      'PO Ref',
      'Items Summary',
      'Currency',
      'Order Total',
      'Verified Paid',
      'Outstanding',
      'Payment Status',
      'Order Status',
    ];

    const dataRows = rows.map((doc) => {
      const buyerObj = doc.buyerId as unknown as {
        companyName?: string;
        country?: string;
      } | null;
      const quoteObj = doc.quotationId as unknown as { quoteNumber?: string } | null;
      const itemsText = doc.items
        .map((it) => `${it.productName} (${it.grade}, ${it.quantity} ${it.unit})`)
        .join('; ');
      const paid = doc.paymentSummary?.totalPaid ?? 0;
      const out = doc.paymentSummary?.outstandingAmount ?? doc.totalAmount;

      return [
        doc.orderNumber,
        (doc.orderDate ?? new Date()).toISOString().slice(0, 10),
        buyerObj?.companyName ?? '',
        doc.destinationCountry || buyerObj?.country || '',
        doc.destinationPort,
        doc.incoterm,
        quoteObj?.quoteNumber ?? doc.commercialSnapshot?.quoteNumber ?? 'Manual',
        doc.poReference ?? '',
        itemsText,
        doc.currency,
        doc.totalAmount,
        paid,
        out,
        doc.paymentStatus,
        ORDER_STATUS_LABELS[doc.orderStatus] ?? doc.orderStatus,
      ];
    });

    const stamp = new Date().toISOString().slice(0, 10);
    if (format === 'xlsx') {
      return {
        buffer: buildSafeXlsxBuffer('Export Orders', headers, dataRows),
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        filename: `jd-enterprises-orders-${stamp}.xlsx`,
      };
    }
    return {
      buffer: buildSafeCsvBuffer(headers, dataRows),
      mimeType: 'text/csv; charset=utf-8',
      filename: `jd-enterprises-orders-${stamp}.csv`,
    };
  }
}
