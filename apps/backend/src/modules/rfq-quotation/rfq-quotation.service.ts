import crypto from 'node:crypto';
import type {
  CurrencyCode,
  IncotermCode,
  QuotationDto,
  QuotationRevisionComparisonDto,
  QuotationRevisionSnapshotDto,
  QuotationStatus,
  RfqDto,
  RfqQuotationDashboardKpis,
  RfqStatus,
} from '@jd/shared';
import {
  BuyerModel,
  DocumentModel,
  EnquiryModel,
  QuotationModel,
  RfqModel,
  UserModel,
  type BuyerDocument,
  type QuotationDocument,
  type QuotationRevisionSnapshot,
  type RfqDocument,
} from '@jd/database';
import type {
  BuyerQuotationResponseInput,
  QuotationDashboardQueryInput,
  QuotationPayloadInput,
  QuotationQueryInput,
  QuotationReviseInput,
  QuotationUpdateDraftInput,
  RfqAssignInput,
  RfqCommentInput,
  RfqConvertFromEnquiryInput,
  RfqCreateInput,
  RfqQueryInput,
  RfqStatusUpdateInput,
  RfqUpdateInput,
} from '@jd/validators';
import type { AppEnv } from '../../config/env.js';
import { AppError } from '../../middleware/errorHandler.js';
import type { EmailService } from '../../services/email.service.js';
import { QuotationPdfService } from '../../services/quotation-pdf.service.js';
import { RfqQuotationNotificationsService } from '../../services/rfq-quotation-notifications.service.js';
import type { StorageService } from '../../services/storage.service.js';
import {
  calculateQuotationTotals,
  compareQuotationRevisions,
  formatCurrencyAmount,
  roundCurrency,
} from '../../utils/quotation-calculator.js';
import type { CrmActor } from '../crm/crm.service.js';

function escapeRegExp(val: string): string {
  return val.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function mapRfqDto(doc: RfqDocument, includeInternalComments = true): RfqDto {
  const buyerObj = doc.buyerId as unknown as {
    _id?: unknown;
    companyName?: string;
    primaryEmail?: string;
    country?: string;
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
  const quotationObj = doc.quotationId as unknown as {
    _id?: unknown;
    quoteNumber?: string;
    status?: QuotationStatus;
    revisionNumber?: number;
  } | null;

  return {
    id: String(doc._id),
    rfqNumber: doc.rfqNumber,
    buyer:
      buyerObj && buyerObj.companyName
        ? {
            id: String(buyerObj._id),
            companyName: buyerObj.companyName,
            primaryEmail: buyerObj.primaryEmail ?? '',
            country: buyerObj.country ?? '',
          }
        : {
            id: String(doc.buyerId),
            companyName: '',
            primaryEmail: '',
            country: doc.destinationCountry,
          },
    enquiry:
      enquiryObj && enquiryObj.referenceCode
        ? { id: String(enquiryObj._id), referenceCode: enquiryObj.referenceCode }
        : null,
    source: doc.source,
    items: (doc.items ?? []).map((it) => ({
      productId: it.productId ? String(it.productId) : null,
      productName: it.productName,
      grade: it.grade,
      specifications: it.specifications,
      quantity: it.quantity,
      unit: it.unit,
      packagingRequirement: it.packagingRequirement,
    })),
    destinationCountry: doc.destinationCountry,
    destinationPort: doc.destinationPort,
    preferredDeliveryDate: doc.preferredDeliveryDate
      ? doc.preferredDeliveryDate.toISOString()
      : null,
    incoterm: doc.incoterm,
    paymentPreferences: doc.paymentPreferences,
    buyerNotes: doc.buyerNotes,
    attachments: (doc.attachments ?? []).map((a) => ({
      documentId: a.documentId ? String(a.documentId) : null,
      filename: a.filename,
      mimeType: a.mimeType,
      sizeBytes: a.sizeBytes,
    })),
    status: doc.status,
    assignedTo:
      assigneeObj && assigneeObj.email
        ? {
            id: String(assigneeObj._id),
            fullName: assigneeObj.fullName ?? assigneeObj.email,
            email: assigneeObj.email,
          }
        : null,
    quotation:
      quotationObj && quotationObj.quoteNumber
        ? {
            id: String(quotationObj._id),
            quoteNumber: quotationObj.quoteNumber,
            status: quotationObj.status ?? 'draft',
            revisionNumber: quotationObj.revisionNumber ?? 1,
          }
        : null,
    comments: (doc.comments ?? [])
      .filter((c) => includeInternalComments || c.isBuyerVisible)
      .map((c) => ({
        authorId: String(c.authorId),
        authorName: c.authorName,
        comment: c.comment,
        isBuyerVisible: c.isBuyerVisible,
        createdAt: c.createdAt ? c.createdAt.toISOString() : new Date().toISOString(),
      })),
    statusHistory: (doc.statusHistory ?? []).map((s) => ({
      status: s.status,
      changedByUserId: s.changedByUserId ? String(s.changedByUserId) : null,
      changedByName: s.changedByName ?? null,
      note: s.note,
      createdAt: s.createdAt ? s.createdAt.toISOString() : new Date().toISOString(),
    })),
    activities: includeInternalComments
      ? (doc.activities ?? []).map((a, idx) => ({
          id: `rfq-act-${String(doc._id)}-${idx}`,
          eventType: a.eventType,
          summary: a.summary,
          actorUserId: a.actorUserId ? String(a.actorUserId) : null,
          actorName: a.actorName ?? null,
          actorEmail: a.actorEmail ?? null,
          metadata: a.metadata,
          createdAt: a.createdAt ? a.createdAt.toISOString() : new Date().toISOString(),
        }))
      : [],
    createdAt: ((doc.get('createdAt') as Date | undefined) ?? new Date()).toISOString(),
    updatedAt: ((doc.get('updatedAt') as Date | undefined) ?? new Date()).toISOString(),
  };
}

function mapRevisionSnapshotDto(rev: QuotationRevisionSnapshot): QuotationRevisionSnapshotDto {
  return {
    revisionNumber: rev.revisionNumber,
    revisionNote: rev.revisionNote,
    items: (rev.items ?? []).map((it) => ({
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
    subtotal: rev.subtotal,
    packagingCharges: rev.packagingCharges ?? 0,
    freightCharges: rev.freightCharges ?? 0,
    insuranceCharges: rev.insuranceCharges ?? 0,
    otherCharges: (rev.otherCharges ?? []).map((c) => ({ label: c.label, amount: c.amount })),
    chargesTotal: rev.chargesTotal ?? 0,
    totalAmount:
      typeof rev.totalAmount === 'number'
        ? rev.totalAmount
        : roundCurrency(rev.subtotal + (rev.chargesTotal ?? 0)),
    currency: rev.currency,
    incoterm: rev.incoterm,
    portOfLoading: rev.portOfLoading,
    destinationPort: rev.destinationPort,
    paymentTerms: rev.paymentTerms,
    validUntil: rev.validUntil.toISOString(),
    notes: rev.notes,
    termsAndConditions: rev.termsAndConditions,
    pdfDocumentId: rev.pdfDocumentId ? String(rev.pdfDocumentId) : null,
    statusAtSnapshot: rev.statusAtSnapshot,
    sentAt: rev.sentAt ? rev.sentAt.toISOString() : null,
    revisedBy: String(rev.revisedBy),
    revisedByName: rev.revisedByName,
    revisedAt: rev.revisedAt ? rev.revisedAt.toISOString() : new Date().toISOString(),
  };
}

function mapQuotationDto(doc: QuotationDocument, includeInternal = true): QuotationDto {
  const buyerObj = doc.buyerId as unknown as {
    _id?: unknown;
    companyName?: string;
    primaryEmail?: string;
    country?: string;
    phone?: string;
    address?: string;
    city?: string;
  } | null;
  const enquiryObj = doc.enquiryId as unknown as {
    _id?: unknown;
    referenceCode?: string;
  } | null;
  const rfqObj = doc.rfqId as unknown as {
    _id?: unknown;
    rfqNumber?: string;
    status?: RfqStatus;
  } | null;

  return {
    id: String(doc._id),
    quoteNumber: doc.quoteNumber,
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
            country: '',
          },
    enquiry:
      enquiryObj && enquiryObj.referenceCode
        ? { id: String(enquiryObj._id), referenceCode: enquiryObj.referenceCode }
        : null,
    rfq:
      rfqObj && rfqObj.rfqNumber
        ? {
            id: String(rfqObj._id),
            rfqNumber: rfqObj.rfqNumber,
            status: rfqObj.status ?? 'quoted',
          }
        : null,
    revisionNumber: doc.revisionNumber,
    revisions: (doc.revisions ?? [])
      .filter(
        (r) =>
          includeInternal ||
          (r.statusAtSnapshot !== 'draft' && r.sentAt !== null && r.sentAt !== undefined),
      )
      .map(mapRevisionSnapshotDto),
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
    currency: doc.currency,
    subtotal: doc.subtotal,
    packagingCharges: doc.packagingCharges ?? 0,
    freightCharges: doc.freightCharges ?? 0,
    insuranceCharges: doc.insuranceCharges ?? 0,
    otherCharges: (doc.otherCharges ?? []).map((c) => ({ label: c.label, amount: c.amount })),
    chargesTotal: doc.chargesTotal ?? 0,
    totalAmount:
      typeof doc.totalAmount === 'number'
        ? doc.totalAmount
        : roundCurrency(doc.subtotal + (doc.chargesTotal ?? 0)),
    incoterm: doc.incoterm,
    portOfLoading: doc.portOfLoading,
    destinationPort: doc.destinationPort,
    paymentTerms: doc.paymentTerms,
    validUntil: doc.validUntil.toISOString(),
    notes: doc.notes,
    termsAndConditions: doc.termsAndConditions,
    ...(includeInternal ? { internalNotes: doc.internalNotes } : {}),
    status: doc.status,
    pdfDocumentId: doc.pdfDocumentId ? String(doc.pdfDocumentId) : null,
    sentAt: doc.sentAt ? doc.sentAt.toISOString() : null,
    respondedAt: doc.respondedAt ? doc.respondedAt.toISOString() : null,
    respondedByUserId: doc.respondedByUserId ? String(doc.respondedByUserId) : null,
    respondedByName: doc.respondedByName ?? null,
    respondedByEmail: doc.respondedByEmail ?? null,
    responseAction: doc.responseAction ?? null,
    responseNote: doc.responseNote ?? null,
    buyerResponses: (doc.buyerResponses ?? []).map((r) => ({
      action: r.action,
      note: r.note,
      respondedByUserId: String(r.respondedByUserId),
      respondedByName: r.respondedByName,
      respondedByEmail: r.respondedByEmail,
      revisionNumber: r.revisionNumber,
      respondedAt: r.respondedAt ? r.respondedAt.toISOString() : new Date().toISOString(),
    })),
    expiryReminderSentAt: doc.expiryReminderSentAt
      ? doc.expiryReminderSentAt.toISOString()
      : null,
    activities: includeInternal
      ? (doc.activities ?? []).map((a, idx) => ({
          id: `qt-act-${String(doc._id)}-${idx}`,
          eventType: a.eventType,
          summary: a.summary,
          actorUserId: a.actorUserId ? String(a.actorUserId) : null,
          actorName: a.actorName ?? null,
          actorEmail: a.actorEmail ?? null,
          metadata: a.metadata,
          createdAt: a.createdAt ? a.createdAt.toISOString() : new Date().toISOString(),
        }))
      : [],
    createdAt: ((doc.get('createdAt') as Date | undefined) ?? new Date()).toISOString(),
    updatedAt: ((doc.get('updatedAt') as Date | undefined) ?? new Date()).toISOString(),
  };
}

export class RfqQuotationService {
  private readonly notifications: RfqQuotationNotificationsService;
  private readonly pdfService: QuotationPdfService;

  constructor(
    env: AppEnv,
    emailService: EmailService,
    private readonly storage: StorageService,
  ) {
    this.notifications = new RfqQuotationNotificationsService(env, emailService);
    this.pdfService = new QuotationPdfService(storage);
  }

  private async generateRfqNumber(): Promise<string> {
    const year = new Date().getUTCFullYear();
    const prefix = `JDE-RFQ-${year}-`;
    const latest = await RfqModel.findOne({
      rfqNumber: new RegExp(`^${escapeRegExp(prefix)}`),
    })
      .sort({ rfqNumber: -1 })
      .select('rfqNumber');

    let seq = 1;
    if (latest?.rfqNumber) {
      const tail = Number.parseInt(latest.rfqNumber.slice(prefix.length), 10);
      if (Number.isFinite(tail) && tail >= 1) {
        seq = tail + 1;
      }
    }
    return `${prefix}${String(seq).padStart(4, '0')}`;
  }

  private async generateQuoteNumber(): Promise<string> {
    const year = new Date().getUTCFullYear();
    const prefix = `JDE-QT-${year}-`;
    const latest = await QuotationModel.findOne({
      quoteNumber: new RegExp(`^${escapeRegExp(prefix)}`),
    })
      .sort({ quoteNumber: -1 })
      .select('quoteNumber');

    let seq = 1;
    if (latest?.quoteNumber) {
      const tail = Number.parseInt(latest.quoteNumber.slice(prefix.length), 10);
      if (Number.isFinite(tail) && tail >= 1) {
        seq = tail + 1;
      }
    }
    return `${prefix}${String(seq).padStart(4, '0')}`;
  }

  async registerRfqAttachment(params: {
    buyerId?: string | null;
    uploadedBy?: string | null;
    storageDriver: 'local' | 'r2';
    storageKey: string;
    originalFilename: string;
    mimeType: string;
    sizeBytes: number;
    buffer: Buffer;
    visibility?: 'admin_only' | 'buyer_authorized';
  }) {
    const checksumSha256 = crypto.createHash('sha256').update(params.buffer).digest('hex');
    const doc = await DocumentModel.create({
      title: `RFQ Attachment: ${params.originalFilename}`,
      category: 'other',
      visibility: params.visibility ?? 'buyer_authorized',
      buyerId: params.buyerId ?? null,
      storageDriver: params.storageDriver,
      storageKey: params.storageKey,
      originalFilename: params.originalFilename,
      mimeType: params.mimeType,
      sizeBytes: params.sizeBytes,
      checksumSha256,
      checklistStatus: 'submitted',
      uploadedBy: params.uploadedBy ?? null,
    });
    return {
      documentId: String(doc._id),
      filename: doc.originalFilename,
      mimeType: doc.mimeType,
      sizeBytes: doc.sizeBytes,
    };
  }

  private async buildPopulatedRfqDto(rfqId: string, includeInternal = true): Promise<RfqDto> {
    const populated = await RfqModel.findById(rfqId)
      .populate('buyerId', 'companyName primaryEmail country')
      .populate('enquiryId', 'referenceCode')
      .populate('assignedTo', 'fullName email')
      .populate('quotationId', 'quoteNumber status revisionNumber');
    if (!populated) {
      throw new AppError(404, 'RFQ_NOT_FOUND', 'RFQ record not found');
    }
    return mapRfqDto(populated, includeInternal);
  }

  async createRfq(
    input: RfqCreateInput,
    options: {
      buyerId: string;
      source: 'buyer_portal' | 'admin_panel' | 'converted_enquiry';
      actor: CrmActor;
      includeInternal?: boolean;
    },
  ): Promise<RfqDto> {
    const buyer = await BuyerModel.findById(options.buyerId);
    if (!buyer || buyer.archivedAt) {
      throw new AppError(404, 'BUYER_NOT_FOUND', 'Buyer profile not found or archived');
    }

    const attachmentIds = input.attachmentIds ?? [];
    const attachments: Array<{
      documentId: string;
      filename: string;
      mimeType: string;
      sizeBytes: number;
    }> = [];

    if (attachmentIds.length > 0) {
      const docs = await Promise.all(
        attachmentIds.map((docId) => DocumentModel.findById(docId)),
      );
      for (const d of docs) {
        if (!d) continue;
        // Ensure a buyer portal user cannot attach another buyer's document ID
        if (
          options.source === 'buyer_portal' &&
          d.buyerId &&
          String(d.buyerId) !== options.buyerId
        ) {
          throw new AppError(403, 'FORBIDDEN', 'Cannot attach document belonging to another buyer');
        }
        attachments.push({
          documentId: String(d._id),
          filename: d.originalFilename,
          mimeType: d.mimeType,
          sizeBytes: d.sizeBytes,
        });
      }
    }

    const status: RfqStatus = input.submitImmediately ? 'submitted' : 'draft';
    const items = input.items.map((it) => ({
      productId: it.productId ?? null,
      productName: it.productName.trim(),
      grade: it.grade.trim(),
      specifications: it.specifications?.trim() || undefined,
      quantity: it.quantity,
      unit: it.unit.trim() || 'MT',
      packagingRequirement: it.packagingRequirement?.trim() || undefined,
    }));

    let created: RfqDocument | null = null;
    for (let attempt = 0; attempt < 4; attempt++) {
      const rfqNumber = await this.generateRfqNumber();
      try {
        created = await RfqModel.create({
          rfqNumber,
          buyerId: buyer._id,
          enquiryId: input.enquiryId ?? null,
          source: options.source,
          items,
          destinationCountry: input.destinationCountry.trim(),
          destinationPort: input.destinationPort.trim(),
          preferredDeliveryDate: input.preferredDeliveryDate
            ? new Date(input.preferredDeliveryDate)
            : null,
          incoterm: input.incoterm ?? buyer.preferredIncoterms ?? 'CIF',
          paymentPreferences: input.paymentPreferences?.trim() || undefined,
          buyerNotes: input.buyerNotes?.trim() || undefined,
          attachments,
          status,
          assignedTo: input.assignedTo ?? buyer.accountOwnerId ?? null,
          statusHistory: [
            {
              status,
              changedByUserId: (options.actor.userId ?? null) as unknown as undefined,
              changedByName: options.actor.fullName ?? options.actor.email ?? 'System',
              note:
                options.source === 'converted_enquiry'
                  ? 'Converted from CRM Enquiry'
                  : 'RFQ created',
              createdAt: new Date(),
            },
          ],
          activities: [
            {
              eventType: 'rfq_created',
              summary: `RFQ ${rfqNumber} created (${items.length} item(s), ${status})`,
              actorUserId: (options.actor.userId ?? null) as unknown as undefined,
              actorEmail: options.actor.email ?? null,
              actorName: options.actor.fullName ?? options.actor.email ?? 'Buyer',
              metadata: { source: options.source, itemCount: items.length },
              createdAt: new Date(),
            },
          ],
          createdBy: (options.actor.userId ?? null) as unknown as undefined,
        });
        break;
      } catch (err) {
        if ((err as { code?: number }).code === 11000 && attempt < 3) {
          continue;
        }
        throw err;
      }
    }

    if (!created) {
      throw new AppError(500, 'RFQ_CREATE_FAILED', 'Unable to allocate unique RFQ number');
    }

    if (attachments.length > 0) {
      await Promise.all(
        attachments.map((a) =>
          DocumentModel.findByIdAndUpdate(a.documentId, {
            $set: { rfqId: created!._id, buyerId: buyer._id },
          }),
        ),
      );
    }

    buyer.activities.push({
      eventType: 'rfq_created',
      summary: `RFQ ${created.rfqNumber} created for ${items.map((i) => `${i.productName} (${i.quantity} ${i.unit})`).join(', ')}`,
      actorUserId: (options.actor.userId ?? null) as unknown as undefined,
      actorEmail: options.actor.email ?? null,
      actorName: options.actor.fullName ?? options.actor.email ?? 'User',
      metadata: { rfqId: String(created._id), rfqNumber: created.rfqNumber },
      createdAt: new Date(),
    });
    await buyer.save();

    if (status === 'submitted') {
      const buyerUser = await UserModel.findOne({ buyerId: buyer._id, status: 'active' }).select(
        '_id email',
      );
      await this.notifications.notifyRfqCreated({
        rfqId: String(created._id),
        rfqNumber: created.rfqNumber,
        buyerId: String(buyer._id),
        buyerCompany: buyer.companyName,
        buyerEmail: buyer.primaryEmail,
        buyerUserId: buyerUser ? String(buyerUser._id) : null,
        destinationCountry: created.destinationCountry,
        destinationPort: created.destinationPort,
        itemsSummary: items.map((i) => `${i.productName} (${i.quantity} ${i.unit})`).join(', '),
      });
    }

    return this.buildPopulatedRfqDto(String(created._id), options.includeInternal ?? true);
  }

  async convertEnquiryToRfq(
    enquiryId: string,
    input: RfqConvertFromEnquiryInput,
    actor: CrmActor,
  ): Promise<RfqDto> {
    const enquiry = await EnquiryModel.findById(enquiryId);
    if (!enquiry) {
      throw new AppError(404, 'ENQUIRY_NOT_FOUND', 'Enquiry not found');
    }

    const existingRfq = await RfqModel.findOne({ enquiryId: enquiry._id }).select('_id rfqNumber');
    if (existingRfq) {
      throw new AppError(
        409,
        'RFQ_ALREADY_EXISTS',
        `Enquiry ${enquiry.referenceCode} has already been converted to RFQ ${existingRfq.rfqNumber}`,
      );
    }

    const targetBuyerId = input.buyerId ?? (enquiry.buyerId ? String(enquiry.buyerId) : null);
    if (!targetBuyerId) {
      throw new AppError(
        400,
        'ENQUIRY_NEEDS_BUYER',
        'Please convert or link this enquiry to a Buyer Profile before converting to an RFQ.',
      );
    }

    const parsedQty = Number.parseFloat((enquiry.quantity ?? '').replace(/[^0-9.]/g, ''));
    const fallbackQty = Number.isFinite(parsedQty) && parsedQty > 0 ? parsedQty : 25;

    const items = input.items ?? [
      {
        productId: enquiry.productId ? String(enquiry.productId) : null,
        productName: enquiry.productInterest,
        grade: 'Standard Export Grade',
        specifications: enquiry.message.slice(0, 480),
        quantity: fallbackQty,
        unit: 'MT',
        packagingRequirement: enquiry.packagingRequirement || undefined,
      },
    ];

    const createdDto = await this.createRfq(
      {
        buyerId: targetBuyerId,
        enquiryId: String(enquiry._id),
        submitImmediately: input.submitImmediately,
        items,
        destinationCountry: input.destinationCountry ?? enquiry.country,
        destinationPort: input.destinationPort ?? enquiry.destinationPort ?? 'Destination Port TBD',
        preferredDeliveryDate: input.preferredDeliveryDate ?? null,
        incoterm: input.incoterm ?? enquiry.preferredIncoterm ?? 'CIF',
        paymentPreferences: input.paymentPreferences,
        buyerNotes: enquiry.message,
        attachmentIds: (enquiry.attachments ?? [])
          .map((a) => (a.documentId ? String(a.documentId) : ''))
          .filter(Boolean),
        assignedTo: input.assignedTo ?? (enquiry.assignedTo ? String(enquiry.assignedTo) : null),
      },
      {
        buyerId: targetBuyerId,
        source: 'converted_enquiry',
        actor,
        includeInternal: true,
      },
    );

    enquiry.status = 'quotation_pending';
    enquiry.buyerId = (enquiry.buyerId ?? targetBuyerId) as unknown as typeof enquiry.buyerId;
    enquiry.activities.push({
      eventType: 'status_changed',
      summary: `Converted enquiry ${enquiry.referenceCode} into RFQ ${createdDto.rfqNumber}`,
      actorUserId: (actor.userId ?? null) as unknown as undefined,
      actorEmail: actor.email ?? null,
      actorName: actor.fullName ?? actor.email ?? 'Staff',
      metadata: { rfqId: createdDto.id, rfqNumber: createdDto.rfqNumber },
      createdAt: new Date(),
    });
    await enquiry.save();

    return createdDto;
  }

  async listRfqs(query: RfqQueryInput & { buyerIdOverride?: string; includeInternal?: boolean }) {
    const filter: Record<string, unknown> = {};
    if (query.buyerIdOverride) {
      filter.buyerId = query.buyerIdOverride;
    } else if (query.buyerId) {
      filter.buyerId = query.buyerId;
    }
    if (query.status && query.status !== 'all') {
      filter.status = query.status;
    }
    if (query.country?.trim()) {
      filter.destinationCountry = new RegExp(escapeRegExp(query.country.trim()), 'i');
    }

    const docs = await RfqModel.find(filter)
      .populate('buyerId', 'companyName primaryEmail country')
      .populate('enquiryId', 'referenceCode')
      .populate('assignedTo', 'fullName email')
      .populate('quotationId', 'quoteNumber status revisionNumber')
      .sort({ createdAt: query.sortOrder === 'asc' ? 1 : -1 });

    const fromMs = query.dateFrom ? new Date(query.dateFrom).getTime() : null;
    const toMs = query.dateTo ? new Date(query.dateTo).getTime() : null;
    const searchLower = query.search?.trim().toLowerCase() ?? '';
    const productLower = query.product?.trim().toLowerCase() ?? '';

    const filtered = docs.filter((doc) => {
      const createdAt = ((doc.get('createdAt') as Date | undefined) ?? new Date()).getTime();
      if (fromMs !== null && createdAt < fromMs) return false;
      if (toMs !== null && createdAt > toMs) return false;

      if (productLower) {
        const hitProd = (doc.items ?? []).some(
          (i) =>
            i.productName.toLowerCase().includes(productLower) ||
            i.grade.toLowerCase().includes(productLower),
        );
        if (!hitProd) return false;
      }

      if (searchLower) {
        const buyerObj = doc.buyerId as unknown as { companyName?: string } | null;
        const haystack = [
          doc.rfqNumber,
          doc.destinationCountry,
          doc.destinationPort,
          buyerObj?.companyName ?? '',
          ...(doc.items ?? []).map((i) => `${i.productName} ${i.grade}`),
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(searchLower)) return false;
      }
      return true;
    });

    const total = filtered.length;
    const start = (query.page - 1) * query.limit;
    const paged = filtered.slice(start, start + query.limit);

    return {
      data: paged.map((d) => mapRfqDto(d, query.includeInternal ?? true)),
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
  }

  async getRfqById(rfqId: string, options: { buyerIdScope?: string; includeInternal?: boolean } = {}) {
    const doc = await RfqModel.findById(rfqId)
      .populate('buyerId', 'companyName primaryEmail country')
      .populate('enquiryId', 'referenceCode')
      .populate('assignedTo', 'fullName email')
      .populate('quotationId', 'quoteNumber status revisionNumber');

    if (!doc) {
      throw new AppError(404, 'RFQ_NOT_FOUND', 'RFQ record not found');
    }
    const rawBuyerId = (doc.buyerId as unknown as { _id?: unknown })?._id ?? doc.buyerId;
    if (options.buyerIdScope && String(rawBuyerId) !== options.buyerIdScope) {
      throw new AppError(403, 'FORBIDDEN', 'You do not have permission to view this RFQ');
    }
    return mapRfqDto(doc, options.includeInternal ?? true);
  }

  async updateRfq(rfqId: string, input: RfqUpdateInput, actor: CrmActor): Promise<RfqDto> {
    const rfq = await RfqModel.findById(rfqId);
    if (!rfq) {
      throw new AppError(404, 'RFQ_NOT_FOUND', 'RFQ record not found');
    }

    if (input.items) {
      rfq.items = input.items.map((it) => ({
        productId: (it.productId ?? null) as unknown as undefined,
        productName: it.productName.trim(),
        grade: it.grade.trim(),
        specifications: it.specifications?.trim() || undefined,
        quantity: it.quantity,
        unit: it.unit.trim() || 'MT',
        packagingRequirement: it.packagingRequirement?.trim() || undefined,
      }));
    }
    if (input.destinationCountry !== undefined) rfq.destinationCountry = input.destinationCountry;
    if (input.destinationPort !== undefined) rfq.destinationPort = input.destinationPort;
    if (input.preferredDeliveryDate !== undefined) {
      rfq.preferredDeliveryDate = input.preferredDeliveryDate
        ? new Date(input.preferredDeliveryDate)
        : null;
    }
    if (input.incoterm !== undefined) rfq.incoterm = input.incoterm;
    if (input.paymentPreferences !== undefined) rfq.paymentPreferences = input.paymentPreferences;
    if (input.buyerNotes !== undefined) rfq.buyerNotes = input.buyerNotes;
    if (input.status !== undefined && input.status !== rfq.status) {
      rfq.status = input.status;
      rfq.statusHistory.push({
        status: input.status,
        changedByUserId: (actor.userId ?? null) as unknown as undefined,
        changedByName: actor.fullName ?? actor.email ?? 'Staff',
        createdAt: new Date(),
      });
    }

    rfq.updatedBy = (actor.userId ?? null) as unknown as undefined;
    rfq.activities.push({
      eventType: 'rfq_updated',
      summary: `RFQ ${rfq.rfqNumber} details updated`,
      actorUserId: (actor.userId ?? null) as unknown as undefined,
      actorEmail: actor.email ?? null,
      actorName: actor.fullName ?? actor.email ?? 'Staff',
      createdAt: new Date(),
    });
    await rfq.save();

    return this.buildPopulatedRfqDto(rfqId, true);
  }

  async updateRfqStatus(rfqId: string, input: RfqStatusUpdateInput, actor: CrmActor): Promise<RfqDto> {
    const rfq = await RfqModel.findById(rfqId);
    if (!rfq) {
      throw new AppError(404, 'RFQ_NOT_FOUND', 'RFQ record not found');
    }
    const prev = rfq.status;
    rfq.status = input.status;
    rfq.updatedBy = (actor.userId ?? null) as unknown as undefined;
    rfq.statusHistory.push({
      status: input.status,
      changedByUserId: (actor.userId ?? null) as unknown as undefined,
      changedByName: actor.fullName ?? actor.email ?? 'Staff',
      note: input.note,
      createdAt: new Date(),
    });
    rfq.activities.push({
      eventType: 'status_changed',
      summary: `Status updated from ${prev} to ${input.status}${input.note ? ` (${input.note})` : ''}`,
      actorUserId: (actor.userId ?? null) as unknown as undefined,
      actorEmail: actor.email ?? null,
      actorName: actor.fullName ?? actor.email ?? 'Staff',
      createdAt: new Date(),
    });
    await rfq.save();

    return this.buildPopulatedRfqDto(rfqId, true);
  }

  async assignRfq(rfqId: string, input: RfqAssignInput, actor: CrmActor): Promise<RfqDto> {
    const rfq = await RfqModel.findById(rfqId);
    if (!rfq) {
      throw new AppError(404, 'RFQ_NOT_FOUND', 'RFQ record not found');
    }
    let assigneeName = 'Unassigned';
    if (input.assignedTo) {
      const user = await UserModel.findById(input.assignedTo).select('fullName email status');
      if (!user || user.status !== 'active') {
        throw new AppError(404, 'STAFF_NOT_FOUND', 'Assignee user not found or inactive');
      }
      assigneeName = user.fullName;
      rfq.assignedTo = user._id;
    } else {
      rfq.assignedTo = null;
    }
    rfq.activities.push({
      eventType: 'staff_assigned',
      summary: `Assigned RFQ to ${assigneeName}${input.note ? ` — ${input.note}` : ''}`,
      actorUserId: (actor.userId ?? null) as unknown as undefined,
      actorEmail: actor.email ?? null,
      actorName: actor.fullName ?? actor.email ?? 'Staff',
      createdAt: new Date(),
    });
    await rfq.save();

    return this.buildPopulatedRfqDto(rfqId, true);
  }

  async addRfqComment(rfqId: string, input: RfqCommentInput, actor: CrmActor): Promise<RfqDto> {
    const rfq = await RfqModel.findById(rfqId);
    if (!rfq) {
      throw new AppError(404, 'RFQ_NOT_FOUND', 'RFQ record not found');
    }
    const actorName = actor.fullName ?? actor.email ?? 'Staff';
    rfq.comments.push({
      authorId: actor.userId as unknown as RfqDocument['comments'][number]['authorId'],
      authorName: actorName,
      comment: input.comment.trim(),
      isBuyerVisible: input.isBuyerVisible,
      createdAt: new Date(),
    });
    rfq.activities.push({
      eventType: 'comment_added',
      summary: `${input.isBuyerVisible ? 'Buyer-visible message' : 'Internal comment'} added by ${actorName}`,
      actorUserId: (actor.userId ?? null) as unknown as undefined,
      actorEmail: actor.email ?? null,
      actorName,
      createdAt: new Date(),
    });
    await rfq.save();

    return this.buildPopulatedRfqDto(rfqId, true);
  }

  async attachAdminDocumentToRfq(
    rfqId: string,
    params: {
      storageDriver: 'local' | 'r2';
      storageKey: string;
      originalFilename: string;
      mimeType: string;
      sizeBytes: number;
      buffer: Buffer;
      visibility?: 'admin_only' | 'buyer_authorized';
    },
    actor: CrmActor,
  ): Promise<RfqDto> {
    const rfq = await RfqModel.findById(rfqId);
    if (!rfq) {
      throw new AppError(404, 'RFQ_NOT_FOUND', 'RFQ record not found');
    }
    const reg = await this.registerRfqAttachment({
      buyerId: String(rfq.buyerId),
      uploadedBy: actor.userId ?? null,
      storageDriver: params.storageDriver,
      storageKey: params.storageKey,
      originalFilename: params.originalFilename,
      mimeType: params.mimeType,
      sizeBytes: params.sizeBytes,
      buffer: params.buffer,
      visibility: params.visibility ?? 'buyer_authorized',
    });
    await DocumentModel.findByIdAndUpdate(reg.documentId, { $set: { rfqId: rfq._id } });
    rfq.attachments.push({
      documentId: reg.documentId as unknown as RfqDocument['attachments'][number]['documentId'],
      filename: reg.filename,
      mimeType: reg.mimeType,
      sizeBytes: reg.sizeBytes,
    });
    rfq.activities.push({
      eventType: 'document_uploaded',
      summary: `Attached file "${reg.filename}"`,
      actorUserId: (actor.userId ?? null) as unknown as undefined,
      actorEmail: actor.email ?? null,
      actorName: actor.fullName ?? actor.email ?? 'Staff',
      createdAt: new Date(),
    });
    await rfq.save();

    return this.buildPopulatedRfqDto(rfqId, true);
  }

  // =========================================================================
  // QUOTATIONS MANAGEMENT + SERVER CALCULATION + PDF + REVISIONS + BUYER WORKFLOW
  // =========================================================================

  private async buildPopulatedQuotationDto(
    quotationId: string,
    includeInternal = true,
  ): Promise<QuotationDto> {
    const populated = await QuotationModel.findById(quotationId)
      .populate('buyerId', 'companyName primaryEmail country phone address city')
      .populate('enquiryId', 'referenceCode')
      .populate('rfqId', 'rfqNumber status');
    if (!populated) {
      throw new AppError(404, 'QUOTATION_NOT_FOUND', 'Quotation record not found');
    }
    return mapQuotationDto(populated, includeInternal);
  }

  async createQuotation(input: QuotationPayloadInput, actor: CrmActor): Promise<QuotationDto> {
    const buyer = await BuyerModel.findById(input.buyerId);
    if (!buyer || buyer.archivedAt) {
      throw new AppError(404, 'BUYER_NOT_FOUND', 'Buyer profile not found or archived');
    }

    let linkedRfq: RfqDocument | null = null;
    if (input.rfqId) {
      linkedRfq = await RfqModel.findById(input.rfqId);
      if (!linkedRfq) {
        throw new AppError(404, 'RFQ_NOT_FOUND', 'Referenced RFQ not found');
      }
      if (String(linkedRfq.buyerId) !== String(buyer._id)) {
        throw new AppError(
          400,
          'BUYER_RFQ_MISMATCH',
          'Selected Buyer does not match the Buyer on the linked RFQ',
        );
      }
    }

    const totals = calculateQuotationTotals({
      items: input.items,
      packagingCharges: input.packagingCharges,
      freightCharges: input.freightCharges,
      insuranceCharges: input.insuranceCharges,
      otherCharges: input.otherCharges,
    });

    const validUntil = new Date(input.validUntil);
    const actorName = actor.fullName ?? actor.email ?? 'Admin';

    let created: QuotationDocument | null = null;
    for (let attempt = 0; attempt < 4; attempt++) {
      const quoteNumber = await this.generateQuoteNumber();
      try {
        created = await QuotationModel.create({
          quoteNumber,
          buyerId: buyer._id,
          enquiryId: input.enquiryId ?? linkedRfq?.enquiryId ?? null,
          rfqId: linkedRfq?._id ?? null,
          revisionNumber: 1,
          revisions: [],
          items: totals.items as unknown as QuotationDocument['items'],
          currency: input.currency,
          subtotal: totals.subtotal,
          packagingCharges: totals.packagingCharges,
          freightCharges: totals.freightCharges,
          insuranceCharges: totals.insuranceCharges,
          otherCharges: totals.otherCharges,
          chargesTotal: totals.chargesTotal,
          totalAmount: totals.totalAmount,
          incoterm: input.incoterm,
          portOfLoading: input.portOfLoading.trim(),
          destinationPort: input.destinationPort.trim(),
          paymentTerms: input.paymentTerms.trim(),
          validUntil,
          notes: input.notes?.trim() || undefined,
          termsAndConditions: input.termsAndConditions?.trim() || undefined,
          internalNotes: input.internalNotes?.trim() || undefined,
          status: 'draft',
          activities: [
            {
              eventType: 'quotation_created',
              summary: `Draft Quotation ${quoteNumber} (Rev #1) created for ${formatCurrencyAmount(totals.totalAmount, input.currency)}`,
              actorUserId: (actor.userId ?? null) as unknown as undefined,
              actorEmail: actor.email ?? null,
              actorName,
              metadata: {
                rfqId: linkedRfq ? String(linkedRfq._id) : null,
                totalAmount: totals.totalAmount,
                currency: input.currency,
              },
              createdAt: new Date(),
            },
          ],
          createdBy: actor.userId as unknown as QuotationDocument['createdBy'],
          updatedBy: actor.userId as unknown as QuotationDocument['updatedBy'],
        });
        break;
      } catch (err) {
        if ((err as { code?: number }).code === 11000 && attempt < 3) {
          continue;
        }
        throw err;
      }
    }

    if (!created) {
      throw new AppError(500, 'QUOTATION_CREATE_FAILED', 'Unable to allocate unique quotation number');
    }

    if (linkedRfq) {
      linkedRfq.quotationId = created._id;
      if (['draft', 'submitted', 'under_review', 'clarification_required'].includes(linkedRfq.status)) {
        linkedRfq.status = 'quotation_in_progress';
        linkedRfq.statusHistory.push({
          status: 'quotation_in_progress',
          changedByUserId: (actor.userId ?? null) as unknown as undefined,
          changedByName: actorName,
          note: `Quotation ${created.quoteNumber} started`,
          createdAt: new Date(),
        });
      }
      linkedRfq.activities.push({
        eventType: 'quotation_created',
        summary: `Quotation ${created.quoteNumber} created from RFQ`,
        actorUserId: (actor.userId ?? null) as unknown as undefined,
        actorEmail: actor.email ?? null,
        actorName,
        createdAt: new Date(),
      });
      await linkedRfq.save();
    }

    buyer.activities.push({
      eventType: 'quotation_created',
      summary: `Draft Quotation ${created.quoteNumber} prepared (${formatCurrencyAmount(totals.totalAmount, input.currency)})`,
      actorUserId: (actor.userId ?? null) as unknown as undefined,
      actorEmail: actor.email ?? null,
      actorName,
      metadata: { quotationId: String(created._id), quoteNumber: created.quoteNumber },
      createdAt: new Date(),
    });
    await buyer.save();

    return this.buildPopulatedQuotationDto(String(created._id), true);
  }

  async updateDraftQuotation(
    quotationId: string,
    input: QuotationUpdateDraftInput,
    actor: CrmActor,
  ): Promise<QuotationDto> {
    const doc = await QuotationModel.findById(quotationId);
    if (!doc) {
      throw new AppError(404, 'QUOTATION_NOT_FOUND', 'Quotation record not found');
    }

    if (doc.status !== 'draft') {
      throw new AppError(
        409,
        'QUOTATION_LOCKED',
        `Quotation ${doc.quoteNumber} has status "${doc.status}" and is immutable. Use "Revise Quotation" to preserve snapshot Rev #${doc.revisionNumber} and create Revision #${doc.revisionNumber + 1}.`,
      );
    }

    const nextItems =
      input.items ??
      doc.items.map((i) => ({
        productId: i.productId ? String(i.productId) : null,
        productName: i.productName,
        grade: i.grade,
        specifications: i.specifications,
        packaging: i.packaging,
        quantity: i.quantity,
        unit: i.unit,
        unitPrice: i.unitPrice,
      }));

    const totals = calculateQuotationTotals({
      items: nextItems,
      packagingCharges: input.packagingCharges ?? doc.packagingCharges,
      freightCharges: input.freightCharges ?? doc.freightCharges,
      insuranceCharges: input.insuranceCharges ?? doc.insuranceCharges,
      otherCharges: input.otherCharges ?? doc.otherCharges,
    });

    doc.items = totals.items as unknown as QuotationDocument['items'];
    doc.subtotal = totals.subtotal;
    doc.packagingCharges = totals.packagingCharges;
    doc.freightCharges = totals.freightCharges;
    doc.insuranceCharges = totals.insuranceCharges;
    doc.otherCharges = totals.otherCharges;
    doc.chargesTotal = totals.chargesTotal;
    doc.totalAmount = totals.totalAmount;

    if (input.currency !== undefined) doc.currency = input.currency;
    if (input.incoterm !== undefined) doc.incoterm = input.incoterm;
    if (input.portOfLoading !== undefined) doc.portOfLoading = input.portOfLoading.trim();
    if (input.destinationPort !== undefined) doc.destinationPort = input.destinationPort.trim();
    if (input.paymentTerms !== undefined) doc.paymentTerms = input.paymentTerms.trim();
    if (input.validUntil !== undefined) doc.validUntil = new Date(input.validUntil);
    if (input.notes !== undefined) doc.notes = input.notes.trim() || undefined;
    if (input.termsAndConditions !== undefined) {
      doc.termsAndConditions = input.termsAndConditions.trim() || undefined;
    }
    if (input.internalNotes !== undefined) {
      doc.internalNotes = input.internalNotes.trim() || undefined;
    }
    if (input.enquiryId !== undefined) {
      doc.enquiryId = (input.enquiryId ?? null) as unknown as typeof doc.enquiryId;
    }

    doc.updatedBy = (actor.userId ?? null) as unknown as QuotationDocument['updatedBy'];
    // Clear cached draft PDF since figures changed
    doc.pdfDocumentId = null;

    doc.activities.push({
      eventType: 'quotation_updated',
      summary: `Draft updated (Rev #${doc.revisionNumber}, total ${formatCurrencyAmount(totals.totalAmount, doc.currency)})`,
      actorUserId: (actor.userId ?? null) as unknown as undefined,
      actorEmail: actor.email ?? null,
      actorName: actor.fullName ?? actor.email ?? 'Admin',
      createdAt: new Date(),
    });
    await doc.save();

    return this.buildPopulatedQuotationDto(quotationId, true);
  }

  async generateAndStorePdf(
    quotationId: string,
    actor: CrmActor,
  ): Promise<{ quotation: QuotationDto; buffer: Buffer; filename: string; documentId: string }> {
    const doc = await QuotationModel.findById(quotationId)
      .populate('buyerId', 'companyName primaryEmail country phone address city contacts')
      .populate('rfqId', 'rfqNumber')
      .populate('enquiryId', 'referenceCode');

    if (!doc) {
      throw new AppError(404, 'QUOTATION_NOT_FOUND', 'Quotation record not found');
    }

    const buyerPop = doc.buyerId as unknown as BuyerDocument;
    const rfqPop = doc.rfqId as unknown as { rfqNumber?: string } | null;
    const enqPop = doc.enquiryId as unknown as { referenceCode?: string } | null;
    const primaryContact = buyerPop.contacts?.find((c) => c.isPrimary) ?? buyerPop.contacts?.[0];

    const pdfBuffer = await this.pdfService.generateQuotationPdf({
      quoteNumber: doc.quoteNumber,
      revisionNumber: doc.revisionNumber,
      status: doc.status,
      issuedAt: doc.sentAt ?? (doc.get('createdAt') as Date | undefined) ?? new Date(),
      validUntil: doc.validUntil,
      rfqNumber: rfqPop?.rfqNumber ?? null,
      enquiryRef: enqPop?.referenceCode ?? null,
      buyer: {
        companyName: buyerPop.companyName,
        primaryEmail: buyerPop.primaryEmail,
        phone: buyerPop.phone,
        country: buyerPop.country,
        city: buyerPop.city,
        address: buyerPop.address,
        contactName: primaryContact?.name,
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
      packagingCharges: doc.packagingCharges ?? 0,
      freightCharges: doc.freightCharges ?? 0,
      insuranceCharges: doc.insuranceCharges ?? 0,
      otherCharges: doc.otherCharges ?? [],
      chargesTotal: doc.chargesTotal ?? 0,
      totalAmount: doc.totalAmount,
      incoterm: doc.incoterm,
      portOfLoading: doc.portOfLoading,
      destinationPort: doc.destinationPort,
      paymentTerms: doc.paymentTerms,
      notes: doc.notes,
      termsAndConditions: doc.termsAndConditions,
    });

    const filename = `${doc.quoteNumber}-Rev${doc.revisionNumber}.pdf`;
    const stored = await this.storage.uploadObject({
      scope: 'private',
      folder: `quotations/${String(doc._id)}`,
      originalFilename: filename,
      buffer: pdfBuffer,
      contentType: 'application/pdf',
    });

    const checksumSha256 = crypto.createHash('sha256').update(pdfBuffer).digest('hex');
    const pdfDoc = await DocumentModel.create({
      title: `Quotation ${doc.quoteNumber} (Rev #${doc.revisionNumber})`,
      category: 'quotation_pdf',
      visibility: doc.status === 'draft' ? 'admin_only' : 'buyer_authorized',
      buyerId: buyerPop._id,
      rfqId: doc.rfqId ?? null,
      enquiryId: doc.enquiryId ?? null,
      quotationId: doc._id,
      storageDriver: stored.storageDriver,
      storageKey: stored.storageKey,
      originalFilename: filename,
      mimeType: 'application/pdf',
      sizeBytes: stored.sizeBytes,
      checksumSha256,
      checklistStatus: 'approved',
      uploadedBy: actor.userId ?? null,
    });

    doc.pdfDocumentId = pdfDoc._id;
    const activeSnapIdx = doc.revisions.findIndex((r) => r.revisionNumber === doc.revisionNumber);
    if (activeSnapIdx >= 0) {
      doc.revisions[activeSnapIdx]!.pdfDocumentId = pdfDoc._id;
    }
    doc.activities.push({
      eventType: 'pdf_generated',
      summary: `Generated PDF ${filename} (Rev #${doc.revisionNumber})`,
      actorUserId: (actor.userId ?? null) as unknown as undefined,
      actorEmail: actor.email ?? null,
      actorName: actor.fullName ?? actor.email ?? 'Admin',
      createdAt: new Date(),
    });
    await doc.save();

    const dto = await this.buildPopulatedQuotationDto(quotationId, true);
    return { quotation: dto, buffer: pdfBuffer, filename, documentId: String(pdfDoc._id) };
  }

  async getPdfDownloadForQuotation(
    quotationId: string,
    options: { buyerIdScope?: string; actor?: CrmActor } = {},
  ): Promise<{ buffer: Buffer; filename: string }> {
    const doc = await QuotationModel.findById(quotationId);
    if (!doc) {
      throw new AppError(404, 'QUOTATION_NOT_FOUND', 'Quotation record not found');
    }
    if (options.buyerIdScope) {
      if (String(doc.buyerId) !== options.buyerIdScope) {
        throw new AppError(403, 'FORBIDDEN', 'You cannot access another buyer’s quotation');
      }
      if (doc.status === 'draft' && doc.revisions.length === 0) {
        throw new AppError(403, 'FORBIDDEN', 'Draft quotations are not accessible prior to sending');
      }
    }

    if (doc.pdfDocumentId) {
      const pdfDoc = await DocumentModel.findById(doc.pdfDocumentId);
      if (pdfDoc && (!options.buyerIdScope || pdfDoc.visibility === 'buyer_authorized')) {
        const stored = await this.storage.readPrivateObject(pdfDoc.storageKey);
        return { buffer: stored.buffer, filename: pdfDoc.originalFilename };
      }
    }

    const generated = await this.generateAndStorePdf(
      quotationId,
      options.actor ?? { userId: null, fullName: 'System PDF', email: null },
    );
    return { buffer: generated.buffer, filename: generated.filename };
  }

  async sendQuotation(
    quotationId: string,
    input: { messageToBuyer?: string },
    actor: CrmActor,
  ): Promise<QuotationDto> {
    const doc = await QuotationModel.findById(quotationId);
    if (!doc) {
      throw new AppError(404, 'QUOTATION_NOT_FOUND', 'Quotation record not found');
    }

    if (doc.status === 'accepted' || doc.status === 'cancelled') {
      throw new AppError(
        409,
        'QUOTATION_FINALIZED',
        `Cannot re-send quotation in status "${doc.status}".`,
      );
    }

    const buyer = await BuyerModel.findById(doc.buyerId);
    if (!buyer) {
      throw new AppError(404, 'BUYER_NOT_FOUND', 'Buyer profile not found');
    }

    const isRevision = doc.revisionNumber > 1;
    const targetStatus: QuotationStatus = isRevision ? 'revised' : 'sent';
    const sentNow = new Date();
    const actorName = actor.fullName ?? actor.email ?? 'Sales Desk';

    doc.status = targetStatus;
    doc.sentAt = sentNow;
    doc.updatedBy = (actor.userId ?? null) as unknown as QuotationDocument['updatedBy'];

    // Freeze / append immutable snapshot for this sent revision
    const existingSnapIdx = doc.revisions.findIndex(
      (r) => r.revisionNumber === doc.revisionNumber,
    );
    const snapshotEntry: QuotationRevisionSnapshot = {
      revisionNumber: doc.revisionNumber,
      revisionNote:
        existingSnapIdx >= 0
          ? doc.revisions[existingSnapIdx]!.revisionNote
          : isRevision
            ? 'Revised quotation dispatched'
            : 'Initial official quotation sent',
      items: doc.items.map((it) => ({
        productId: it.productId ?? null,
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
      insuranceCharges: doc.insuranceCharges ?? 0,
      otherCharges: [...(doc.otherCharges ?? [])],
      chargesTotal: doc.chargesTotal ?? 0,
      totalAmount: doc.totalAmount,
      currency: doc.currency,
      incoterm: doc.incoterm,
      portOfLoading: doc.portOfLoading,
      destinationPort: doc.destinationPort,
      paymentTerms: doc.paymentTerms,
      validUntil: doc.validUntil,
      notes: doc.notes,
      termsAndConditions: doc.termsAndConditions,
      pdfDocumentId: doc.pdfDocumentId ?? null,
      statusAtSnapshot: targetStatus,
      sentAt: sentNow,
      revisedBy: (actor.userId ?? doc.createdBy) as QuotationRevisionSnapshot['revisedBy'],
      revisedByName: actorName,
      revisedAt: sentNow,
    };

    if (existingSnapIdx >= 0) {
      doc.revisions[existingSnapIdx] = snapshotEntry;
    } else {
      doc.revisions.push(snapshotEntry);
    }

    doc.activities.push({
      eventType: isRevision ? 'quotation_revised_sent' : 'quotation_sent',
      summary: `${isRevision ? 'Revised Quotation Rev #' + doc.revisionNumber : 'Quotation'} sent to ${buyer.companyName} (${formatCurrencyAmount(doc.totalAmount, doc.currency)})`,
      actorUserId: (actor.userId ?? null) as unknown as undefined,
      actorEmail: actor.email ?? null,
      actorName,
      createdAt: sentNow,
    });
    await doc.save();

    // Always generate fresh authorized PDF matching final sent figures & snapshot
    const pdfRes = await this.generateAndStorePdf(quotationId, actor);

    if (pdfRes.documentId) {
      await DocumentModel.findByIdAndUpdate(pdfRes.documentId, {
        $set: { visibility: 'buyer_authorized' },
      });
    }

    // Update linked RFQ & Enquiry status cleanly
    if (doc.rfqId) {
      const rfq = await RfqModel.findById(doc.rfqId);
      if (rfq) {
        rfq.status = 'quoted';
        rfq.quotationId = doc._id;
        rfq.statusHistory.push({
          status: 'quoted',
          changedByUserId: (actor.userId ?? null) as unknown as undefined,
          changedByName: actorName,
          note: `${doc.quoteNumber} Rev #${doc.revisionNumber} dispatched`,
          createdAt: sentNow,
        });
        rfq.activities.push({
          eventType: 'quotation_sent',
          summary: `Quotation ${doc.quoteNumber} (Rev #${doc.revisionNumber}) sent to buyer`,
          actorUserId: (actor.userId ?? null) as unknown as undefined,
          actorEmail: actor.email ?? null,
          actorName,
          createdAt: sentNow,
        });
        await rfq.save();
      }
    }

    if (doc.enquiryId) {
      const enq = await EnquiryModel.findById(doc.enquiryId);
      if (enq && enq.status !== 'converted') {
        enq.status = 'quotation_sent';
        enq.activities.push({
          eventType: 'quotation_created',
          summary: `Quotation ${doc.quoteNumber} (Rev #${doc.revisionNumber}) dispatched`,
          actorUserId: (actor.userId ?? null) as unknown as undefined,
          actorEmail: actor.email ?? null,
          actorName,
          createdAt: sentNow,
        });
        await enq.save();
      }
    }

    const portalUsers = await UserModel.find({ buyerId: buyer._id, status: 'active' }).select(
      '_id email',
    );
    await this.notifications.notifyQuotationDispatched({
      quotationId: String(doc._id),
      quoteNumber: doc.quoteNumber,
      revisionNumber: doc.revisionNumber,
      isRevision,
      buyerId: String(buyer._id),
      buyerCompany: buyer.companyName,
      buyerEmail: buyer.primaryEmail,
      buyerUserIds: portalUsers.map((u) => ({ id: String(u._id), email: u.email })),
      totalDisplay: formatCurrencyAmount(doc.totalAmount, doc.currency),
      incoterm: doc.incoterm,
      validUntilIso: doc.validUntil.toISOString(),
      messageToBuyer: input.messageToBuyer,
    });

    return this.buildPopulatedQuotationDto(quotationId, true);
  }

  async reviseQuotation(
    quotationId: string,
    input: QuotationReviseInput,
    actor: CrmActor,
  ): Promise<QuotationDto> {
    const doc = await QuotationModel.findById(quotationId);
    if (!doc) {
      throw new AppError(404, 'QUOTATION_NOT_FOUND', 'Quotation record not found');
    }

    if (doc.status === 'draft') {
      throw new AppError(
        400,
        'QUOTATION_IS_DRAFT',
        'Current revision is already an editable draft. Save draft changes before creating a new revision.',
      );
    }

    if (doc.status === 'accepted' || doc.status === 'cancelled') {
      throw new AppError(
        409,
        'QUOTATION_FINALIZED',
        `Cannot revise a quotation already marked "${doc.status}".`,
      );
    }

    const actorName = actor.fullName ?? actor.email ?? 'Sales Desk';
    const now = new Date();

    // Ensure previous sent revision is frozen immutably inside revisions[] before incrementing
    const prevExists = doc.revisions.some((r) => r.revisionNumber === doc.revisionNumber);
    if (!prevExists) {
      doc.revisions.push({
        revisionNumber: doc.revisionNumber,
        revisionNote: 'Frozen prior revision snapshot',
        items: doc.items.map((it) => ({
          productId: it.productId ?? null,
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
        insuranceCharges: doc.insuranceCharges ?? 0,
        otherCharges: [...(doc.otherCharges ?? [])],
        chargesTotal: doc.chargesTotal ?? 0,
        totalAmount: doc.totalAmount,
        currency: doc.currency,
        incoterm: doc.incoterm,
        portOfLoading: doc.portOfLoading,
        destinationPort: doc.destinationPort,
        paymentTerms: doc.paymentTerms,
        validUntil: doc.validUntil,
        notes: doc.notes,
        termsAndConditions: doc.termsAndConditions,
        pdfDocumentId: doc.pdfDocumentId ?? null,
        statusAtSnapshot: doc.status,
        sentAt: doc.sentAt ?? null,
        revisedBy: (actor.userId ?? doc.createdBy) as QuotationRevisionSnapshot['revisedBy'],
        revisedByName: actorName,
        revisedAt: now,
      });
    }

    const nextItems =
      input.items ??
      doc.items.map((i) => ({
        productId: i.productId ? String(i.productId) : null,
        productName: i.productName,
        grade: i.grade,
        specifications: i.specifications,
        packaging: i.packaging,
        quantity: i.quantity,
        unit: i.unit,
        unitPrice: i.unitPrice,
      }));

    const totals = calculateQuotationTotals({
      items: nextItems,
      packagingCharges: input.packagingCharges ?? doc.packagingCharges,
      freightCharges: input.freightCharges ?? doc.freightCharges,
      insuranceCharges: input.insuranceCharges ?? doc.insuranceCharges,
      otherCharges: input.otherCharges ?? doc.otherCharges,
    });

    const nextRevNumber = doc.revisionNumber + 1;
    doc.revisionNumber = nextRevNumber;
    doc.items = totals.items as unknown as QuotationDocument['items'];
    doc.subtotal = totals.subtotal;
    doc.packagingCharges = totals.packagingCharges;
    doc.freightCharges = totals.freightCharges;
    doc.insuranceCharges = totals.insuranceCharges;
    doc.otherCharges = totals.otherCharges;
    doc.chargesTotal = totals.chargesTotal;
    doc.totalAmount = totals.totalAmount;

    if (input.currency !== undefined) doc.currency = input.currency;
    if (input.incoterm !== undefined) doc.incoterm = input.incoterm;
    if (input.portOfLoading !== undefined) doc.portOfLoading = input.portOfLoading.trim();
    if (input.destinationPort !== undefined) doc.destinationPort = input.destinationPort.trim();
    if (input.paymentTerms !== undefined) doc.paymentTerms = input.paymentTerms.trim();
    if (input.validUntil !== undefined) doc.validUntil = new Date(input.validUntil);
    if (input.notes !== undefined) doc.notes = input.notes.trim() || undefined;
    if (input.termsAndConditions !== undefined) {
      doc.termsAndConditions = input.termsAndConditions.trim() || undefined;
    }
    if (input.internalNotes !== undefined) {
      doc.internalNotes = input.internalNotes.trim() || undefined;
    }

    doc.status = 'draft';
    doc.sentAt = null;
    doc.pdfDocumentId = null;
    doc.updatedBy = (actor.userId ?? null) as unknown as QuotationDocument['updatedBy'];

    // Store revision metadata placeholder for nextRevNumber
    doc.revisions.push({
      revisionNumber: nextRevNumber,
      revisionNote: input.revisionNote.trim(),
      items: doc.items.map((it) => ({
        productId: it.productId ?? null,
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
      insuranceCharges: doc.insuranceCharges ?? 0,
      otherCharges: [...(doc.otherCharges ?? [])],
      chargesTotal: doc.chargesTotal ?? 0,
      totalAmount: doc.totalAmount,
      currency: doc.currency,
      incoterm: doc.incoterm,
      portOfLoading: doc.portOfLoading,
      destinationPort: doc.destinationPort,
      paymentTerms: doc.paymentTerms,
      validUntil: doc.validUntil,
      notes: doc.notes,
      termsAndConditions: doc.termsAndConditions,
      pdfDocumentId: null,
      statusAtSnapshot: 'draft',
      sentAt: null,
      revisedBy: (actor.userId ?? doc.createdBy) as QuotationRevisionSnapshot['revisedBy'],
      revisedByName: actorName,
      revisedAt: now,
    });

    doc.activities.push({
      eventType: 'quotation_revision_created',
      summary: `Revision #${nextRevNumber} drafted by ${actorName}: ${input.revisionNote.trim()}`,
      actorUserId: (actor.userId ?? null) as unknown as undefined,
      actorEmail: actor.email ?? null,
      actorName,
      metadata: { revisionNumber: nextRevNumber },
      createdAt: now,
    });
    await doc.save();

    return this.buildPopulatedQuotationDto(quotationId, true);
  }

  async compareRevisions(
    quotationId: string,
    fromRev: number,
    toRev: number,
    buyerIdScope?: string,
  ): Promise<QuotationRevisionComparisonDto> {
    const q = await this.getQuotationById(quotationId, {
      buyerIdScope,
      includeInternal: !buyerIdScope,
    });

    const fromSnap = q.revisions.find((r) => r.revisionNumber === fromRev);
    const toSnap = q.revisions.find((r) => r.revisionNumber === toRev);
    if (!fromSnap || !toSnap) {
      throw new AppError(404, 'REVISION_NOT_FOUND', 'Requested quotation revision snapshot not found');
    }
    return compareQuotationRevisions(fromSnap, toSnap);
  }

  async listQuotations(
    query: QuotationQueryInput & { buyerIdOverride?: string; includeInternal?: boolean },
  ) {
    const filter: Record<string, unknown> = {};
    if (query.buyerIdOverride) {
      filter.buyerId = query.buyerIdOverride;
    } else if (query.buyerId) {
      filter.buyerId = query.buyerId;
    }
    if (query.status && query.status !== 'all') {
      filter.status = query.status;
    }
    if (query.currency && query.currency !== 'all') {
      filter.currency = query.currency;
    }

    const docs = await QuotationModel.find(filter)
      .populate('buyerId', 'companyName primaryEmail country phone address city')
      .populate('enquiryId', 'referenceCode')
      .populate('rfqId', 'rfqNumber status')
      .sort({ createdAt: query.sortOrder === 'asc' ? 1 : -1 });

    const fromMs = query.dateFrom ? new Date(query.dateFrom).getTime() : null;
    const toMs = query.dateTo ? new Date(query.dateTo).getTime() : null;
    const searchLower = query.search?.trim().toLowerCase() ?? '';
    const countryLower = query.country?.trim().toLowerCase() ?? '';
    const productLower = query.product?.trim().toLowerCase() ?? '';

    const filtered = docs.filter((doc) => {
      // Never expose unsent draft quotations with no sent history to Buyer Portal
      if (query.buyerIdOverride && doc.status === 'draft' && (doc.revisions ?? []).every((r) => r.statusAtSnapshot === 'draft')) {
        return false;
      }

      const createdAt = ((doc.get('createdAt') as Date | undefined) ?? new Date()).getTime();
      if (fromMs !== null && createdAt < fromMs) return false;
      if (toMs !== null && createdAt > toMs) return false;

      const buyerObj = doc.buyerId as unknown as {
        companyName?: string;
        country?: string;
      } | null;

      if (countryLower && !(buyerObj?.country ?? '').toLowerCase().includes(countryLower)) {
        return false;
      }
      if (productLower) {
        const hitProd = (doc.items ?? []).some(
          (i) =>
            i.productName.toLowerCase().includes(productLower) ||
            i.grade.toLowerCase().includes(productLower),
        );
        if (!hitProd) return false;
      }

      if (searchLower) {
        const rfqObj = doc.rfqId as unknown as { rfqNumber?: string } | null;
        const haystack = [
          doc.quoteNumber,
          rfqObj?.rfqNumber ?? '',
          buyerObj?.companyName ?? '',
          buyerObj?.country ?? '',
          doc.destinationPort,
          ...(doc.items ?? []).map((i) => `${i.productName} ${i.grade}`),
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(searchLower)) return false;
      }
      return true;
    });

    const total = filtered.length;
    const start = (query.page - 1) * query.limit;
    const paged = filtered.slice(start, start + query.limit);

    return {
      data: paged.map((d) => mapQuotationDto(d, query.includeInternal ?? true)),
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
  }

  async getQuotationById(
    quotationId: string,
    options: { buyerIdScope?: string; includeInternal?: boolean } = {},
  ): Promise<QuotationDto> {
    const doc = await QuotationModel.findById(quotationId)
      .populate('buyerId', 'companyName primaryEmail country phone address city')
      .populate('enquiryId', 'referenceCode')
      .populate('rfqId', 'rfqNumber status');

    if (!doc) {
      throw new AppError(404, 'QUOTATION_NOT_FOUND', 'Quotation record not found');
    }

    const rawBuyerId = (doc.buyerId as unknown as { _id?: unknown })?._id ?? doc.buyerId;
    if (options.buyerIdScope) {
      if (String(rawBuyerId) !== options.buyerIdScope) {
        throw new AppError(403, 'FORBIDDEN', 'You cannot access another buyer’s quotation');
      }
      const hasSentSnapshot = (doc.revisions ?? []).some((r) => r.statusAtSnapshot !== 'draft');
      if (doc.status === 'draft' && !hasSentSnapshot) {
        throw new AppError(403, 'FORBIDDEN', 'Draft quotation has not been dispatched to buyer yet');
      }
    }

    return mapQuotationDto(doc, options.includeInternal ?? true);
  }

  async respondToQuotationAsBuyer(
    quotationId: string,
    buyerId: string,
    actor: { userId: string; fullName: string; email: string },
    input: BuyerQuotationResponseInput,
  ): Promise<QuotationDto> {
    const doc = await QuotationModel.findById(quotationId);
    if (!doc) {
      throw new AppError(404, 'QUOTATION_NOT_FOUND', 'Quotation record not found');
    }

    if (String(doc.buyerId) !== buyerId) {
      throw new AppError(403, 'FORBIDDEN', 'You are not authorized to respond to this quotation');
    }

    if (doc.status === 'draft') {
      throw new AppError(403, 'QUOTATION_NOT_SENT', 'Cannot respond to an unsent draft quotation');
    }
    if (doc.status === 'accepted' || doc.status === 'cancelled') {
      throw new AppError(
        409,
        'QUOTATION_ALREADY_FINALIZED',
        `Quotation ${doc.quoteNumber} is already ${doc.status}.`,
      );
    }
    if (input.action === 'accepted' && doc.validUntil.getTime() < Date.now()) {
      doc.status = 'expired';
      await doc.save();
      throw new AppError(
        400,
        'QUOTATION_EXPIRED',
        `Quotation ${doc.quoteNumber} expired on ${doc.validUntil.toISOString().slice(0, 10)}. Request a revision from JD Enterprises.`,
      );
    }

    const now = new Date();
    const statusMap: Record<BuyerQuotationResponseInput['action'], QuotationStatus> = {
      accepted: 'accepted',
      rejected: 'rejected',
      clarification_requested: 'clarification_required',
    };
    const nextStatus = statusMap[input.action];

    doc.status = nextStatus;
    doc.respondedAt = now;
    doc.respondedByUserId = actor.userId as unknown as QuotationDocument['respondedByUserId'];
    doc.respondedByName = actor.fullName;
    doc.respondedByEmail = actor.email;
    doc.responseAction = input.action;
    doc.responseNote = input.note?.trim() || null;

    doc.buyerResponses.push({
      action: input.action,
      note: input.note?.trim() || undefined,
      respondedByUserId:
        actor.userId as unknown as QuotationDocument['buyerResponses'][number]['respondedByUserId'],
      respondedByName: actor.fullName,
      respondedByEmail: actor.email,
      revisionNumber: doc.revisionNumber,
      respondedAt: now,
    });

    const summaryText =
      input.action === 'accepted'
        ? `ACCEPTED by ${actor.fullName} (${actor.email}) at ${now.toISOString()}`
        : input.action === 'rejected'
          ? `REJECTED by ${actor.fullName}: ${input.note ?? 'No reason specified'}`
          : `Clarification requested by ${actor.fullName}: ${input.note ?? ''}`;

    doc.activities.push({
      eventType: `buyer_${input.action}`,
      summary: summaryText,
      actorUserId: actor.userId as unknown as undefined,
      actorEmail: actor.email,
      actorName: actor.fullName,
      metadata: { revisionNumber: doc.revisionNumber, action: input.action },
      createdAt: now,
    });
    await doc.save();

    if (doc.rfqId) {
      const rfq = await RfqModel.findById(doc.rfqId);
      if (rfq) {
        const nextRfqStatus: RfqStatus =
          input.action === 'accepted'
            ? 'accepted'
            : input.action === 'rejected'
              ? 'rejected'
              : 'clarification_required';
        rfq.status = nextRfqStatus;
        rfq.statusHistory.push({
          status: nextRfqStatus,
          changedByUserId: actor.userId as unknown as undefined,
          changedByName: actor.fullName,
          note: input.note?.trim(),
          createdAt: now,
        });
        rfq.activities.push({
          eventType: `buyer_${input.action}`,
          summary: `${doc.quoteNumber} ${summaryText}`,
          actorUserId: actor.userId as unknown as undefined,
          actorEmail: actor.email,
          actorName: actor.fullName,
          createdAt: now,
        });
        await rfq.save();
      }
    }

    if (doc.enquiryId) {
      const enq = await EnquiryModel.findById(doc.enquiryId);
      if (enq) {
        if (input.action === 'accepted' && enq.status !== 'converted') {
          enq.status = 'converted';
          enq.convertedAt = now;
        } else if (input.action === 'clarification_requested') {
          enq.status = 'negotiation';
        }
        enq.activities.push({
          eventType: `buyer_${input.action}`,
          summary: `${doc.quoteNumber} ${summaryText}`,
          actorUserId: actor.userId as unknown as undefined,
          actorEmail: actor.email,
          actorName: actor.fullName,
          createdAt: now,
        });
        await enq.save();
      }
    }

    const buyer = await BuyerModel.findById(buyerId);
    if (buyer) {
      buyer.activities.push({
        eventType: `buyer_${input.action}`,
        summary: `${doc.quoteNumber} (Rev #${doc.revisionNumber}) ${summaryText}`,
        actorUserId: actor.userId as unknown as undefined,
        actorEmail: actor.email,
        actorName: actor.fullName,
        createdAt: now,
      });
      await buyer.save();
    }

    const owner = await UserModel.findById(doc.createdBy).select('_id email');
    await this.notifications.notifyBuyerResponse({
      quotationId: String(doc._id),
      quoteNumber: doc.quoteNumber,
      revisionNumber: doc.revisionNumber,
      buyerId,
      buyerCompany: buyer?.companyName ?? 'Buyer',
      action: input.action,
      respondedByName: actor.fullName,
      respondedByEmail: actor.email,
      respondedAtIso: now.toISOString(),
      note: input.note,
      ownerEmail: owner?.email ?? null,
      ownerUserId: owner ? String(owner._id) : null,
    });

    return this.buildPopulatedQuotationDto(quotationId, false);
  }

  async sendExpiryReminder(quotationId: string, actor: CrmActor): Promise<QuotationDto> {
    const doc = await QuotationModel.findById(quotationId);
    if (!doc) {
      throw new AppError(404, 'QUOTATION_NOT_FOUND', 'Quotation record not found');
    }

    const buyer = await BuyerModel.findById(doc.buyerId);
    if (!buyer) {
      throw new AppError(404, 'BUYER_NOT_FOUND', 'Buyer profile not found');
    }
    const buyerUser = await UserModel.findOne({ buyerId: buyer._id, status: 'active' }).select(
      '_id',
    );

    await this.notifications.notifyExpiryReminder({
      quotationId: String(doc._id),
      quoteNumber: doc.quoteNumber,
      revisionNumber: doc.revisionNumber,
      buyerId: String(buyer._id),
      buyerCompany: buyer.companyName,
      buyerEmail: buyer.primaryEmail,
      buyerUserId: buyerUser ? String(buyerUser._id) : null,
      validUntilIso: doc.validUntil.toISOString(),
      totalDisplay: formatCurrencyAmount(doc.totalAmount, doc.currency),
    });

    doc.expiryReminderSentAt = new Date();
    doc.activities.push({
      eventType: 'expiry_reminder_sent',
      summary: `Quotation validity expiry reminder sent to ${buyer.primaryEmail}`,
      actorUserId: (actor.userId ?? null) as unknown as undefined,
      actorEmail: actor.email ?? null,
      actorName: actor.fullName ?? actor.email ?? 'Admin',
      createdAt: new Date(),
    });
    await doc.save();

    return this.buildPopulatedQuotationDto(quotationId, true);
  }

  async getDashboardKpis(query: QuotationDashboardQueryInput): Promise<RfqQuotationDashboardKpis> {
    const [allRfqs, allQuotes] = await Promise.all([
      RfqModel.find({})
        .populate('buyerId', 'companyName country')
        .select('status buyerId destinationCountry items createdAt'),
      QuotationModel.find({})
        .populate('buyerId', 'companyName country')
        .select('status buyerId currency totalAmount validUntil items createdAt'),
    ]);

    const fromMs = query.dateFrom ? new Date(query.dateFrom).getTime() : null;
    const toMs = query.dateTo ? new Date(query.dateTo).getTime() : null;
    const productLower = query.product?.trim().toLowerCase() ?? '';
    const countryLower = query.country?.trim().toLowerCase() ?? '';

    const filteredRfqs = allRfqs.filter((r) => {
      const created = ((r.get('createdAt') as Date | undefined) ?? new Date()).getTime();
      if (fromMs !== null && created < fromMs) return false;
      if (toMs !== null && created > toMs) return false;
      const b = r.buyerId as unknown as { _id?: unknown; country?: string } | null;
      if (query.buyerId && String(b?._id ?? r.buyerId) !== query.buyerId) return false;
      if (countryLower && !r.destinationCountry.toLowerCase().includes(countryLower)) return false;
      if (productLower) {
        const hit = (r.items ?? []).some(
          (i) =>
            i.productName.toLowerCase().includes(productLower) ||
            i.grade.toLowerCase().includes(productLower),
        );
        if (!hit) return false;
      }
      return true;
    });

    const filteredQuotes = allQuotes.filter((q) => {
      const created = ((q.get('createdAt') as Date | undefined) ?? new Date()).getTime();
      if (fromMs !== null && created < fromMs) return false;
      if (toMs !== null && created > toMs) return false;
      const b = q.buyerId as unknown as { _id?: unknown; country?: string } | null;
      if (query.buyerId && String(b?._id ?? q.buyerId) !== query.buyerId) return false;
      if (countryLower && !(b?.country ?? '').toLowerCase().includes(countryLower)) return false;
      if (query.currency && query.currency !== 'all' && q.currency !== query.currency) return false;
      if (query.status && query.status !== 'all' && q.status !== query.status) return false;
      if (productLower) {
        const hit = (q.items ?? []).some(
          (i) =>
            i.productName.toLowerCase().includes(productLower) ||
            i.grade.toLowerCase().includes(productLower),
        );
        if (!hit) return false;
      }
      return true;
    });

    const nowMs = Date.now();
    const sevenDaysMs = nowMs + 7 * 24 * 60 * 60 * 1000;

    const totalRfqs = filteredRfqs.length;
    const newRfqs = filteredRfqs.filter((r) => r.status === 'submitted').length;
    const rfqsUnderReview = filteredRfqs.filter(
      (r) => r.status === 'under_review' || r.status === 'clarification_required',
    ).length;

    const quotationsInProgress = filteredQuotes.filter(
      (q) => q.status === 'draft' || q.status === 'clarification_required',
    ).length;
    const quotationsSent = filteredQuotes.filter(
      (q) => q.status === 'sent' || q.status === 'revised',
    ).length;
    const acceptedQuotations = filteredQuotes.filter((q) => q.status === 'accepted').length;
    const rejectedQuotations = filteredQuotes.filter((q) => q.status === 'rejected').length;
    const expiringQuotations = filteredQuotes.filter(
      (q) =>
        (q.status === 'sent' || q.status === 'revised') &&
        q.validUntil.getTime() >= nowMs &&
        q.validUntil.getTime() <= sevenDaysMs,
    ).length;

    const totalQuotations = filteredQuotes.length;
    const decidedOrSent = quotationsSent + acceptedQuotations + rejectedQuotations;
    const quotationConversionRatePercent =
      decidedOrSent > 0 ? Math.round((acceptedQuotations / decidedOrSent) * 1000) / 10 : 0;

    const statusMap = new Map<QuotationStatus, number>();
    const currencyMap = new Map<CurrencyCode, { count: number; totalValue: number }>();
    const countryMap = new Map<string, number>();

    for (const q of filteredQuotes) {
      statusMap.set(q.status, (statusMap.get(q.status) ?? 0) + 1);
      const cur = currencyMap.get(q.currency) ?? { count: 0, totalValue: 0 };
      cur.count += 1;
      cur.totalValue = roundCurrency(cur.totalValue + (q.totalAmount ?? 0));
      currencyMap.set(q.currency, cur);

      const b = q.buyerId as unknown as { country?: string } | null;
      const cName = b?.country || 'Unspecified';
      countryMap.set(cName, (countryMap.get(cName) ?? 0) + 1);
    }

    return {
      totalRfqs,
      newRfqs,
      rfqsUnderReview,
      quotationsInProgress,
      quotationsSent,
      acceptedQuotations,
      rejectedQuotations,
      expiringQuotations,
      totalQuotations,
      quotationConversionRatePercent,
      byStatus: Array.from(statusMap.entries()).map(([status, count]) => ({ status, count })),
      byCurrency: Array.from(currencyMap.entries()).map(([currency, v]) => ({
        currency,
        count: v.count,
        totalValue: v.totalValue,
      })),
      byCountry: Array.from(countryMap.entries())
        .map(([country, count]) => ({ country, count }))
        .sort((a, b) => b.count - a.count),
    };
  }
}
