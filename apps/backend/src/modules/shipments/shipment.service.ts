import crypto from 'node:crypto';
import mongoose, { Types } from 'mongoose';
import {
  DEFAULT_EXPORT_CHECKLIST,
  SHIPMENT_STATUS_LABELS,
  SHIPMENT_STATUSES,
  type CurrencyCode,
  type DocumentCategory,
  type DocumentChecklistStatus,
  type DocumentVisibility,
  type ExportChecklistConfigDto,
  type ExportChecklistTemplateItem,
  type ExportDocumentCenterItemDto,
  type IncotermCode,
  type OrderStatus,
  type ShipmentDashboardKpis,
  type ShipmentDto,
  type ShipmentStatus,
} from '@jd/shared';
import {
  BuyerModel,
  CmsSiteSettingsModel,
  DocumentModel,
  OrderModel,
  ShipmentModel,
  UserModel,
  type CmsSiteSettingsPayload,
} from '@jd/database';
import type {
  DocumentChecklistUpdateInput,
  DocumentQueryInput,
  ExportChecklistConfigUpdateInput,
  ExportDocumentUploadInput,
  ShipmentChecklistItemUpdateInput,
  ShipmentCreateInput,
  ShipmentMilestoneInput,
  ShipmentNoteInput,
  ShipmentPdfGenerateInput,
  ShipmentQueryInput,
  ShipmentStatusInput,
  ShipmentUpdateInput,
} from '@jd/validators';
import type { AppEnv } from '../../config/env.js';
import { AppError } from '../../middleware/errorHandler.js';
import type { EmailService } from '../../services/email.service.js';
import { ExportDocPdfService } from '../../services/export-doc-pdf.service.js';
import { ShipmentNotificationsService } from '../../services/shipment-notifications.service.js';
import type { StorageService } from '../../services/storage.service.js';
import {
  computeExportPackingSummary,
  isValidShipmentStatusTransition,
  nextRecommendedOrderStatusForShipment,
} from '../../utils/shipment-lifecycle.js';
import type { CrmActor } from '../crm/crm.service.js';

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function escapeCsvCell(value: unknown): string {
  const raw = String(value ?? '');
  const formulaProtected = /^[=+\-@]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(formulaProtected)) {
    return `"${formulaProtected.replace(/"/g, '""')}"`;
  }
  return formulaProtected;
}

export class ShipmentService {
  private readonly pdfService: ExportDocPdfService;
  private readonly notifications: ShipmentNotificationsService;

  constructor(
    private readonly env: AppEnv,
    emailService: EmailService,
    private readonly storage: StorageService,
  ) {
    this.pdfService = new ExportDocPdfService(storage);
    this.notifications = new ShipmentNotificationsService(env, emailService);
  }

  private async nextSequence(
    field: 'shipmentNumber' | 'commercialInvoiceNumber' | 'packingListNumber',
    prefixCode: string,
  ): Promise<string> {
    const year = new Date().getUTCFullYear();
    const prefix = `${prefixCode}-${year}-`;
    const latest = await ShipmentModel.findOne({ [field]: new RegExp(`^${prefix}\\d+$`) })
      .sort({ [field]: -1 })
      .select(field)
      .lean();
    let next = 1;
    const raw = (latest as Record<string, unknown> | null)?.[field];
    if (typeof raw === 'string') {
      const n = Number.parseInt(raw.replace(prefix, ''), 10);
      if (Number.isFinite(n)) next = n + 1;
    }
    return `${prefix}${String(next).padStart(4, '0')}`;
  }

  private async findBuyerUserIdentities(
    buyerId: string | Types.ObjectId,
  ): Promise<Array<{ id: string; email: string }>> {
    const users = await UserModel.find({
      buyerId,
      isActive: true,
    })
      .select('email')
      .lean();
    return users.map((u) => ({ id: String(u._id), email: u.email }));
  }

  async getExportChecklistConfig(): Promise<ExportChecklistConfigDto> {
    const existing = await CmsSiteSettingsModel.findOne({ key: 'export_doc_checklist' }).lean();
    const data = existing?.publishedData as
      | { items?: ExportChecklistTemplateItem[]; updatedAt?: string }
      | undefined;

    if (data?.items && Array.isArray(data.items) && data.items.length > 0) {
      return {
        items: [...data.items].sort((a, b) => a.sortOrder - b.sortOrder),
        updatedAt:
          data.updatedAt ??
          ((existing as { updatedAt?: Date } | null)?.updatedAt?.toISOString() ||
            new Date().toISOString()),
      };
    }

    const fallback = {
      items: DEFAULT_EXPORT_CHECKLIST.map((it) => ({ ...it })),
      updatedAt: new Date().toISOString(),
    };
    await CmsSiteSettingsModel.findOneAndUpdate(
      { key: 'export_doc_checklist' },
      {
        $setOnInsert: {
          key: 'export_doc_checklist',
          draftData: fallback as unknown as CmsSiteSettingsPayload,
          publishedData: fallback as unknown as CmsSiteSettingsPayload,
          status: 'published',
          publishedAt: new Date(),
        },
      },
      { upsert: true, new: true },
    );
    return fallback;
  }

  async updateExportChecklistConfig(
    input: ExportChecklistConfigUpdateInput,
    actor: CrmActor,
  ): Promise<ExportChecklistConfigDto> {
    const normalizedItems: ExportChecklistTemplateItem[] = [...input.items]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((item, idx) => ({
        code: item.code.toLowerCase(),
        label: item.label.trim(),
        category: item.category,
        description: item.description?.trim() || undefined,
        required: item.required,
        enabled: item.enabled,
        buyerVisibleByDefault: item.buyerVisibleByDefault,
        sortOrder: idx + 1,
      }));

    const payload: ExportChecklistConfigDto = {
      items: normalizedItems,
      updatedAt: new Date().toISOString(),
    };

    await CmsSiteSettingsModel.findOneAndUpdate(
      { key: 'export_doc_checklist' },
      {
        $set: {
          key: 'export_doc_checklist',
          draftData: payload as unknown as CmsSiteSettingsPayload,
          publishedData: payload as unknown as CmsSiteSettingsPayload,
          status: 'published',
          publishedAt: new Date(),
          updatedBy: (actor.userId as never) ?? null,
        },
      },
      { upsert: true, new: true },
    );

    return payload;
  }

  private async mapShipmentDto(
    doc: Record<string, unknown>,
    options: { buyerScoped?: boolean } = {},
  ): Promise<ShipmentDto> {
    const orderRaw = doc.orderId as Record<string, unknown> | null;
    const buyerRaw = doc.buyerId as Record<string, unknown> | null;
    const shipmentId = doc._id as Types.ObjectId;

    const docFilter: Record<string, unknown> = { shipmentId };
    if (options.buyerScoped) {
      docFilter.visibility = 'buyer_authorized';
    }
    const rawDocs = await DocumentModel.find(docFilter).sort({ createdAt: -1 }).lean();

    const docTitleMap = new Map<string, string>();
    for (const d of rawDocs) {
      docTitleMap.set(String(d._id), d.title);
    }

    const rawChecklist = Array.isArray(doc.checklist)
      ? (doc.checklist as Array<Record<string, unknown>>)
      : [];

    const visibleChecklist = rawChecklist.map((c) => {
      const linkedDocId = c.documentId ? String(c.documentId) : null;
      const accessibleTitle = linkedDocId ? docTitleMap.get(linkedDocId) ?? null : null;
      return {
        code: String(c.code),
        label: String(c.label),
        category: c.category as DocumentCategory,
        required: Boolean(c.required),
        status: (c.status as DocumentChecklistStatus) ?? 'pending',
        documentId: options.buyerScoped && !accessibleTitle ? null : linkedDocId,
        documentTitle: accessibleTitle,
        notes: typeof c.notes === 'string' ? c.notes : undefined,
        updatedByName: options.buyerScoped
          ? undefined
          : typeof c.updatedByName === 'string'
            ? c.updatedByName
            : null,
        updatedAt: c.updatedAt ? new Date(String(c.updatedAt)).toISOString() : null,
      };
    });

    const rawMilestones = Array.isArray(doc.milestones)
      ? (doc.milestones as Array<Record<string, unknown>>)
      : [];
    const rawNotes = Array.isArray(doc.internalNotes)
      ? (doc.internalNotes as Array<Record<string, unknown>>)
      : [];
    const rawActivities = Array.isArray(doc.activities)
      ? (doc.activities as Array<Record<string, unknown>>)
      : [];

    return {
      id: String(doc._id),
      shipmentNumber: String(doc.shipmentNumber),
      order: {
        id: orderRaw ? String(orderRaw._id) : '',
        orderNumber: orderRaw ? String(orderRaw.orderNumber ?? '') : '',
        orderStatus: (orderRaw?.orderStatus as OrderStatus) ?? 'confirmed',
        totalAmount: Number(orderRaw?.totalAmount ?? 0),
        currency: (orderRaw?.currency as CurrencyCode) ?? 'USD',
        incoterm: (orderRaw?.incoterm as IncotermCode) ?? 'CIF',
      },
      buyer: {
        id: buyerRaw ? String(buyerRaw._id) : '',
        companyName: buyerRaw ? String(buyerRaw.companyName ?? '') : '',
        country: buyerRaw ? String(buyerRaw.country ?? '') : '',
        primaryEmail: buyerRaw ? String(buyerRaw.primaryEmail ?? '') : '',
      },
      portOfLoading: String(doc.portOfLoading),
      destinationPort: String(doc.destinationPort),
      destinationCountry:
        typeof doc.destinationCountry === 'string' ? doc.destinationCountry : undefined,
      incoterm: (doc.incoterm as IncotermCode | undefined) ?? undefined,
      shippingLine: typeof doc.shippingLine === 'string' ? doc.shippingLine : undefined,
      vesselName: typeof doc.vesselName === 'string' ? doc.vesselName : undefined,
      voyageNumber: typeof doc.voyageNumber === 'string' ? doc.voyageNumber : undefined,
      bookingReference:
        typeof doc.bookingReference === 'string' ? doc.bookingReference : undefined,
      containerType: typeof doc.containerType === 'string' ? doc.containerType : undefined,
      containerNumbers: Array.isArray(doc.containerNumbers)
        ? (doc.containerNumbers as string[])
        : [],
      sealNumbers: Array.isArray(doc.sealNumbers) ? (doc.sealNumbers as string[]) : [],
      billOfLadingNumber:
        typeof doc.billOfLadingNumber === 'string' ? doc.billOfLadingNumber : undefined,
      trackingReference:
        typeof doc.trackingReference === 'string' ? doc.trackingReference : undefined,
      packagesCount: typeof doc.packagesCount === 'number' ? doc.packagesCount : null,
      netWeightKg: typeof doc.netWeightKg === 'number' ? doc.netWeightKg : null,
      grossWeightKg: typeof doc.grossWeightKg === 'number' ? doc.grossWeightKg : null,
      commercialInvoiceNumber:
        typeof doc.commercialInvoiceNumber === 'string'
          ? doc.commercialInvoiceNumber
          : undefined,
      packingListNumber:
        typeof doc.packingListNumber === 'string' ? doc.packingListNumber : undefined,
      shippingInstructionsNotes: options.buyerScoped
        ? undefined
        : typeof doc.shippingInstructionsNotes === 'string'
          ? doc.shippingInstructionsNotes
          : undefined,
      estimatedDeparture: doc.estimatedDeparture
        ? new Date(String(doc.estimatedDeparture)).toISOString()
        : null,
      actualDeparture: doc.actualDeparture
        ? new Date(String(doc.actualDeparture)).toISOString()
        : null,
      estimatedArrival: doc.estimatedArrival
        ? new Date(String(doc.estimatedArrival)).toISOString()
        : null,
      actualArrival: doc.actualArrival
        ? new Date(String(doc.actualArrival)).toISOString()
        : null,
      deliveredAt: doc.deliveredAt ? new Date(String(doc.deliveredAt)).toISOString() : null,
      status: (doc.status as ShipmentStatus) ?? 'scheduled',
      milestones: rawMilestones.map((m) => ({
        code: String(m.code),
        title: String(m.title),
        location: typeof m.location === 'string' ? m.location : undefined,
        timestamp: new Date(String(m.timestamp)).toISOString(),
        notes: typeof m.notes === 'string' ? m.notes : undefined,
        updatedByUserId: m.updatedBy ? String(m.updatedBy) : null,
        updatedByName: options.buyerScoped
          ? null
          : typeof m.updatedByName === 'string'
            ? m.updatedByName
            : null,
      })),
      checklist: visibleChecklist,
      documents: rawDocs.map((d) => ({
        id: String(d._id),
        title: d.title,
        category: d.category,
        visibility: d.visibility,
        checklistStatus: (d.checklistStatus as DocumentChecklistStatus) ?? 'pending',
        originalFilename: d.originalFilename,
        mimeType: d.mimeType,
        sizeBytes: d.sizeBytes,
        createdAt: ((d as { createdAt?: Date }).createdAt ?? new Date()).toISOString(),
      })),
      internalNotes: options.buyerScoped
        ? []
        : rawNotes.map((n) => ({
            authorId: String(n.authorId),
            authorName: String(n.authorName),
            note: String(n.note),
            createdAt: new Date(String(n.createdAt)).toISOString(),
          })),
      activities: (options.buyerScoped ? [] : rawActivities).map((a) => ({
        eventType: String(a.eventType),
        summary: String(a.summary),
        actorUserId: a.actorUserId ? String(a.actorUserId) : null,
        actorName: typeof a.actorName === 'string' ? a.actorName : null,
        actorEmail: typeof a.actorEmail === 'string' ? a.actorEmail : null,
        createdAt: new Date(String(a.createdAt)).toISOString(),
      })),
      createdAt: ((doc as { createdAt?: Date }).createdAt ?? new Date()).toISOString(),
      updatedAt: ((doc as { updatedAt?: Date }).updatedAt ?? new Date()).toISOString(),
    };
  }

  async getShipmentById(id: string, buyerScopeId?: string): Promise<ShipmentDto> {
    if (!Types.ObjectId.isValid(id)) {
      throw new AppError(400, 'INVALID_ID', 'Invalid shipment ID');
    }

    const doc = await ShipmentModel.findById(id)
      .populate('orderId', 'orderNumber orderStatus totalAmount currency incoterm')
      .populate('buyerId', 'companyName country primaryEmail')
      .lean();

    if (!doc) {
      throw new AppError(404, 'SHIPMENT_NOT_FOUND', 'Shipment not found');
    }

    const buyerObj = doc.buyerId as unknown as { _id?: Types.ObjectId } | Types.ObjectId;
    const ownerBuyerId = buyerObj && typeof buyerObj === 'object' && '_id' in buyerObj
      ? String(buyerObj._id)
      : String(buyerObj);

    if (buyerScopeId && ownerBuyerId !== buyerScopeId) {
      throw new AppError(403, 'FORBIDDEN', 'You cannot access another buyer’s shipment');
    }

    return this.mapShipmentDto(doc as unknown as Record<string, unknown>, {
      buyerScoped: Boolean(buyerScopeId),
    });
  }

  async listShipments(
    query: ShipmentQueryInput,
    options: { buyerScopeId?: string } = {},
  ): Promise<{
    items: ShipmentDto[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }> {
    const filter: Record<string, unknown> = {};
    if (options.buyerScopeId) {
      filter.buyerId = new Types.ObjectId(options.buyerScopeId);
    } else if (query.buyerId) {
      filter.buyerId = new Types.ObjectId(query.buyerId);
    }
    if (query.orderId) {
      filter.orderId = new Types.ObjectId(query.orderId);
    }
    if (query.status !== 'all') {
      filter.status = query.status;
    }
    if (query.port) {
      const rx = new RegExp(escapeRegex(query.port), 'i');
      filter.$or = [{ portOfLoading: rx }, { destinationPort: rx }];
    }
    if (query.search) {
      const rx = new RegExp(escapeRegex(query.search), 'i');
      filter.$and = [
        ...(Array.isArray(filter.$and) ? filter.$and : []),
        {
          $or: [
            { shipmentNumber: rx },
            { billOfLadingNumber: rx },
            { trackingReference: rx },
            { vesselName: rx },
            { bookingReference: rx },
            { containerNumbers: rx },
            { destinationPort: rx },
          ],
        },
      ];
    }

    const skip = (query.page - 1) * query.limit;
    const [docs, total] = await Promise.all([
      ShipmentModel.find(filter)
        .populate('orderId', 'orderNumber orderStatus totalAmount currency incoterm')
        .populate('buyerId', 'companyName country primaryEmail')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(query.limit)
        .lean(),
      ShipmentModel.countDocuments(filter),
    ]);

    const items = await Promise.all(
      docs.map((d) =>
        this.mapShipmentDto(d as unknown as Record<string, unknown>, {
          buyerScoped: Boolean(options.buyerScopeId),
        }),
      ),
    );

    return {
      items,
      total,
      page: query.page,
      limit: query.limit,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    };
  }

  async getDashboardKpis(): Promise<ShipmentDashboardKpis> {
    const [
      totalShipments,
      statusGroups,
      corridorGroups,
      docCounts,
      shipmentsChecklistDocs,
    ] = await Promise.all([
      ShipmentModel.countDocuments({}),
      ShipmentModel.aggregate<{ _id: ShipmentStatus; count: number }>([
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      ShipmentModel.aggregate<{ _id: { pol: string; pod: string }; count: number }>([
        {
          $group: {
            _id: { pol: '$portOfLoading', pod: '$destinationPort' },
            count: { $sum: 1 },
          },
        },
        { $sort: { count: -1 } },
        { $limit: 6 },
      ]),
      DocumentModel.aggregate<{ _id: string; count: number }>([
        {
          $match: {
            $or: [{ shipmentId: { $ne: null } }, { orderId: { $ne: null } }],
          },
        },
        { $group: { _id: '$visibility', count: { $sum: 1 } } },
      ]),
      ShipmentModel.find({})
        .select('status checklist')
        .lean(),
    ]);

    const totalDocuments = docCounts.reduce((acc, row) => acc + row.count, 0);
    const buyerAuthorizedDocuments =
      docCounts.find((row) => row._id === 'buyer_authorized')?.count ?? 0;

    const countMap = new Map<ShipmentStatus, number>();
    for (const s of SHIPMENT_STATUSES) countMap.set(s, 0);
    for (const g of statusGroups) {
      countMap.set(g._id, g.count);
    }

    let pendingRequiredChecklistCount = 0;
    for (const sh of shipmentsChecklistDocs) {
      if (sh.status === 'cancelled') continue;
      for (const item of sh.checklist ?? []) {
        if (item.required && (item.status === 'pending' || item.status === 'draft')) {
          pendingRequiredChecklistCount += 1;
        }
      }
    }

    return {
      totalShipments,
      scheduledCount:
        (countMap.get('scheduled') ?? 0) +
        (countMap.get('stuffing') ?? 0) +
        (countMap.get('gate_in') ?? 0),
      inTransitCount:
        (countMap.get('departed') ?? 0) +
        (countMap.get('in_transit') ?? 0) +
        (countMap.get('arrived') ?? 0),
      customsClearedCount: countMap.get('customs_cleared') ?? 0,
      deliveredCount: countMap.get('delivered') ?? 0,
      totalDocuments,
      buyerAuthorizedDocuments,
      pendingRequiredChecklistCount,
      byStatus: SHIPMENT_STATUSES.map((status) => ({
        status,
        count: countMap.get(status) ?? 0,
      })),
      byCorridor: corridorGroups.map((g) => ({
        corridor: `${g._id.pol} -> ${g._id.pod}`,
        count: g.count,
      })),
    };
  }

  async createShipment(input: ShipmentCreateInput, actor: CrmActor): Promise<ShipmentDto> {
    if (!actor.userId) {
      throw new AppError(401, 'UNAUTHORIZED', 'Authenticated user required');
    }

    const order = await OrderModel.findById(input.orderId);
    if (!order) {
      throw new AppError(404, 'ORDER_NOT_FOUND', 'Linked export order not found');
    }
    if (order.orderStatus === 'cancelled') {
      throw new AppError(
        400,
        'ORDER_CANCELLED',
        'Cannot create a shipment for a cancelled export order',
      );
    }

    const buyer = await BuyerModel.findById(order.buyerId);
    if (!buyer) {
      throw new AppError(404, 'BUYER_NOT_FOUND', 'Linked buyer profile not found');
    }

    const checklistCfg = await this.getExportChecklistConfig();
    const enabledChecklist = checklistCfg.items
      .filter((i) => i.enabled)
      .sort((a, b) => a.sortOrder - b.sortOrder);

    const packingSummary = computeExportPackingSummary(order.commercialSnapshot.items, {
      packagesCount: input.packagesCount,
      netWeightKg: input.netWeightKg,
      grossWeightKg: input.grossWeightKg,
    });

    const shipmentNumber = await this.nextSequence('shipmentNumber', 'JDE-SHP');
    const actorName = actor.fullName ?? actor.email ?? 'JD Enterprises Admin';
    const now = new Date();
    const pol = input.portOfLoading?.trim() || order.commercialSnapshot.portOfLoading;
    const pod = input.destinationPort?.trim() || order.commercialSnapshot.destinationPort;

    const created = await ShipmentModel.create({
      shipmentNumber,
      orderId: order._id,
      buyerId: buyer._id,
      portOfLoading: pol,
      destinationPort: pod,
      destinationCountry:
        input.destinationCountry?.trim() ||
        order.commercialSnapshot.destinationCountry ||
        buyer.country,
      incoterm: input.incoterm ?? order.commercialSnapshot.incoterm,
      shippingLine: input.shippingLine?.trim() || undefined,
      vesselName: input.vesselName?.trim() || undefined,
      voyageNumber: input.voyageNumber?.trim() || undefined,
      bookingReference: input.bookingReference?.trim() || undefined,
      containerType: input.containerType?.trim() || '20ft FCL',
      containerNumbers: input.containerNumbers,
      sealNumbers: input.sealNumbers,
      billOfLadingNumber: input.billOfLadingNumber?.trim() || undefined,
      trackingReference: input.trackingReference?.trim() || undefined,
      packagesCount: packingSummary.estimatedPackagesCount,
      netWeightKg: packingSummary.netWeightKg,
      grossWeightKg: packingSummary.grossWeightKg,
      commercialInvoiceNumber: input.commercialInvoiceNumber?.trim() || undefined,
      packingListNumber: input.packingListNumber?.trim() || undefined,
      shippingInstructionsNotes: input.shippingInstructionsNotes?.trim() || undefined,
      estimatedDeparture: input.estimatedDeparture ? new Date(input.estimatedDeparture) : null,
      estimatedArrival: input.estimatedArrival ? new Date(input.estimatedArrival) : null,
      milestones: [
        {
          code: 'SHIPMENT_SCHEDULED',
          title: 'Shipment Record Scheduled',
          location: pol,
          timestamp: now,
          notes:
            input.initialMilestoneNote?.trim() ||
            `Shipment ${shipmentNumber} linked to order ${order.orderNumber}`,
          updatedBy: new Types.ObjectId(actor.userId),
          updatedByName: actorName,
        },
      ],
      checklist: enabledChecklist.map((c) => ({
        code: c.code,
        label: c.label,
        category: c.category,
        required: c.required,
        status: 'pending' as DocumentChecklistStatus,
        documentId: null,
        updatedAt: now,
      })),
      internalNotes: [],
      activities: [
        {
          eventType: 'shipment_created',
          summary: `Shipment ${shipmentNumber} created for order ${order.orderNumber} (${pol} -> ${pod})`,
          actorUserId: new Types.ObjectId(actor.userId),
          actorEmail: actor.email ?? null,
          actorName,
          createdAt: now,
        },
      ],
      status: 'scheduled',
      createdBy: new Types.ObjectId(actor.userId),
      updatedBy: new Types.ObjectId(actor.userId),
    });

    order.activities.push({
      eventType: 'shipment_created',
      summary: `Shipment ${shipmentNumber} scheduled (${pol} -> ${pod})`,
      actorUserId: new Types.ObjectId(actor.userId),
      actorName,
      actorEmail: actor.email ?? null,
      metadata: { shipmentId: String(created._id), shipmentNumber },
      createdAt: now,
    });
    await order.save();

    buyer.activities.push({
      eventType: 'shipment_created',
      summary: `Shipment ${shipmentNumber} scheduled for order ${order.orderNumber}`,
      actorUserId: new Types.ObjectId(actor.userId),
      actorName,
      actorEmail: actor.email ?? null,
      metadata: { shipmentId: String(created._id), shipmentNumber },
      createdAt: now,
    });
    await buyer.save();

    const buyerUsers = await this.findBuyerUserIdentities(buyer._id);
    await this.notifications.notifyShipmentCreated({
      shipmentId: String(created._id),
      shipmentNumber,
      orderNumber: order.orderNumber,
      buyerId: String(buyer._id),
      buyerCompany: buyer.companyName,
      buyerEmail: buyer.primaryEmail,
      buyerUserIds: buyerUsers,
      portOfLoading: pol,
      destinationPort: pod,
    });

    return this.getShipmentById(String(created._id));
  }

  async updateShipment(
    id: string,
    input: ShipmentUpdateInput,
    actor: CrmActor,
  ): Promise<ShipmentDto> {
    if (!actor.userId) {
      throw new AppError(401, 'UNAUTHORIZED', 'Authenticated user required');
    }

    const doc = await ShipmentModel.findById(id);
    if (!doc) {
      throw new AppError(404, 'SHIPMENT_NOT_FOUND', 'Shipment not found');
    }

    if (input.portOfLoading !== undefined) doc.portOfLoading = input.portOfLoading;
    if (input.destinationPort !== undefined) doc.destinationPort = input.destinationPort;
    if (input.destinationCountry !== undefined) doc.destinationCountry = input.destinationCountry;
    if (input.incoterm !== undefined) doc.incoterm = input.incoterm;
    if (input.shippingLine !== undefined) doc.shippingLine = input.shippingLine;
    if (input.vesselName !== undefined) doc.vesselName = input.vesselName;
    if (input.voyageNumber !== undefined) doc.voyageNumber = input.voyageNumber;
    if (input.bookingReference !== undefined) doc.bookingReference = input.bookingReference;
    if (input.containerType !== undefined) doc.containerType = input.containerType;
    if (input.containerNumbers !== undefined) doc.containerNumbers = input.containerNumbers;
    if (input.sealNumbers !== undefined) doc.sealNumbers = input.sealNumbers;
    if (input.billOfLadingNumber !== undefined) doc.billOfLadingNumber = input.billOfLadingNumber;
    if (input.trackingReference !== undefined) doc.trackingReference = input.trackingReference;
    if (input.packagesCount !== undefined) doc.packagesCount = input.packagesCount;
    if (input.netWeightKg !== undefined) doc.netWeightKg = input.netWeightKg;
    if (input.grossWeightKg !== undefined) doc.grossWeightKg = input.grossWeightKg;
    if (input.commercialInvoiceNumber !== undefined) {
      doc.commercialInvoiceNumber = input.commercialInvoiceNumber;
    }
    if (input.packingListNumber !== undefined) doc.packingListNumber = input.packingListNumber;
    if (input.shippingInstructionsNotes !== undefined) {
      doc.shippingInstructionsNotes = input.shippingInstructionsNotes;
    }
    if (input.estimatedDeparture !== undefined) {
      doc.estimatedDeparture = input.estimatedDeparture ? new Date(input.estimatedDeparture) : null;
    }
    if (input.estimatedArrival !== undefined) {
      doc.estimatedArrival = input.estimatedArrival ? new Date(input.estimatedArrival) : null;
    }
    if (input.actualDeparture !== undefined) {
      doc.actualDeparture = input.actualDeparture ? new Date(input.actualDeparture) : null;
    }
    if (input.actualArrival !== undefined) {
      doc.actualArrival = input.actualArrival ? new Date(input.actualArrival) : null;
    }

    const actorName = actor.fullName ?? actor.email ?? 'JD Enterprises Admin';
    doc.updatedBy = new Types.ObjectId(actor.userId);
    doc.activities.push({
      eventType: 'shipment_updated',
      summary: `Shipment details & logistics references updated by ${actorName}`,
      actorUserId: new Types.ObjectId(actor.userId),
      actorEmail: actor.email ?? null,
      actorName,
      createdAt: new Date(),
    });
    await doc.save();

    return this.getShipmentById(id);
  }

  async updateShipmentStatus(
    id: string,
    input: ShipmentStatusInput,
    actor: CrmActor,
  ): Promise<ShipmentDto> {
    if (!actor.userId) {
      throw new AppError(401, 'UNAUTHORIZED', 'Authenticated user required');
    }

    const doc = await ShipmentModel.findById(id);
    if (!doc) {
      throw new AppError(404, 'SHIPMENT_NOT_FOUND', 'Shipment not found');
    }

    const previousStatus = doc.status;
    if (!isValidShipmentStatusTransition(previousStatus, input.status)) {
      throw new AppError(
        400,
        'INVALID_SHIPMENT_TRANSITION',
        `Cannot transition shipment from "${SHIPMENT_STATUS_LABELS[previousStatus]}" to "${SHIPMENT_STATUS_LABELS[input.status]}"`,
      );
    }

    const now = new Date();
    const actorName = actor.fullName ?? actor.email ?? 'JD Enterprises Admin';
    const nextLabel = SHIPMENT_STATUS_LABELS[input.status] ?? input.status;

    doc.status = input.status;
    if ((input.status === 'departed' || input.status === 'in_transit') && !doc.actualDeparture) {
      doc.actualDeparture = now;
    }
    if (input.status === 'arrived' && !doc.actualArrival) {
      doc.actualArrival = now;
    }
    if (input.status === 'delivered' && !doc.deliveredAt) {
      doc.deliveredAt = now;
    }

    doc.milestones.push({
      code: input.status.toUpperCase(),
      title: `Stage Updated: ${nextLabel}`,
      location: input.location?.trim() || undefined,
      timestamp: now,
      notes: input.note?.trim() || undefined,
      updatedBy: new Types.ObjectId(actor.userId),
      updatedByName: actorName,
    });
    doc.activities.push({
      eventType: 'status_changed',
      summary: `Shipment status changed from ${SHIPMENT_STATUS_LABELS[previousStatus]} to ${nextLabel}`,
      actorUserId: new Types.ObjectId(actor.userId),
      actorEmail: actor.email ?? null,
      actorName,
      createdAt: now,
    });
    doc.updatedBy = new Types.ObjectId(actor.userId);
    await doc.save();

    const [order, buyer] = await Promise.all([
      OrderModel.findById(doc.orderId),
      BuyerModel.findById(doc.buyerId),
    ]);

    if (order && input.syncOrderStatus) {
      const targetOrderStatus = nextRecommendedOrderStatusForShipment(
        order.orderStatus,
        input.status,
      );
      if (targetOrderStatus && order.orderStatus !== targetOrderStatus) {
        const prevOrdStatus = order.orderStatus;
        order.orderStatus = targetOrderStatus;
        if (targetOrderStatus === 'delivered' && !order.deliveredAt) {
          order.deliveredAt = now;
        }
        order.statusHistory.push({
          previousStatus: prevOrdStatus,
          status: targetOrderStatus,
          note: `Synchronized from shipment ${doc.shipmentNumber} (${nextLabel})`,
          changedBy: new Types.ObjectId(actor.userId),
          changedByName: actorName,
          changedAt: now,
        });
        order.activities.push({
          eventType: 'order_shipment_sync',
          summary: `Order moved to ${targetOrderStatus} via shipment ${doc.shipmentNumber}`,
          actorUserId: new Types.ObjectId(actor.userId),
          actorName,
          actorEmail: actor.email ?? null,
          createdAt: now,
        });
        await order.save();
      }
    }

    if (buyer && order && input.notifyBuyer) {
      const buyerUsers = await this.findBuyerUserIdentities(buyer._id);
      await this.notifications.notifyShipmentMilestone({
        shipmentId: String(doc._id),
        shipmentNumber: doc.shipmentNumber,
        orderNumber: order.orderNumber,
        buyerId: String(buyer._id),
        buyerCompany: buyer.companyName,
        buyerEmail: buyer.primaryEmail,
        buyerUserIds: buyerUsers,
        status: input.status,
        milestoneTitle: nextLabel,
        location: input.location,
        notes: input.note,
      });
    }

    return this.getShipmentById(id);
  }

  async addShipmentMilestone(
    id: string,
    input: ShipmentMilestoneInput,
    actor: CrmActor,
  ): Promise<ShipmentDto> {
    if (!actor.userId) {
      throw new AppError(401, 'UNAUTHORIZED', 'Authenticated user required');
    }

    const doc = await ShipmentModel.findById(id);
    if (!doc) {
      throw new AppError(404, 'SHIPMENT_NOT_FOUND', 'Shipment not found');
    }

    const ts = input.timestamp ? new Date(input.timestamp) : new Date();
    const actorName = actor.fullName ?? actor.email ?? 'JD Enterprises Admin';

    doc.milestones.push({
      code: input.code.toUpperCase(),
      title: input.title,
      location: input.location?.trim() || undefined,
      timestamp: ts,
      notes: input.notes?.trim() || undefined,
      updatedBy: new Types.ObjectId(actor.userId),
      updatedByName: actorName,
    });
    doc.activities.push({
      eventType: 'milestone_logged',
      summary: `Milestone "${input.title}"${input.location ? ` (${input.location})` : ''} recorded`,
      actorUserId: new Types.ObjectId(actor.userId),
      actorEmail: actor.email ?? null,
      actorName,
      createdAt: new Date(),
    });
    doc.updatedBy = new Types.ObjectId(actor.userId);
    await doc.save();

    if (input.notifyBuyer) {
      const [order, buyer] = await Promise.all([
        OrderModel.findById(doc.orderId).select('orderNumber'),
        BuyerModel.findById(doc.buyerId).select('companyName primaryEmail'),
      ]);
      if (order && buyer) {
        const buyerUsers = await this.findBuyerUserIdentities(buyer._id);
        await this.notifications.notifyShipmentMilestone({
          shipmentId: String(doc._id),
          shipmentNumber: doc.shipmentNumber,
          orderNumber: order.orderNumber,
          buyerId: String(buyer._id),
          buyerCompany: buyer.companyName,
          buyerEmail: buyer.primaryEmail,
          buyerUserIds: buyerUsers,
          status: doc.status,
          milestoneTitle: input.title,
          location: input.location,
          notes: input.notes,
        });
      }
    }

    return this.getShipmentById(id);
  }

  async addShipmentNote(
    id: string,
    input: ShipmentNoteInput,
    actor: CrmActor,
  ): Promise<ShipmentDto> {
    if (!actor.userId) {
      throw new AppError(401, 'UNAUTHORIZED', 'Authenticated user required');
    }

    const doc = await ShipmentModel.findById(id);
    if (!doc) {
      throw new AppError(404, 'SHIPMENT_NOT_FOUND', 'Shipment not found');
    }
    const actorName = actor.fullName ?? actor.email ?? 'JD Enterprises Admin';
    doc.internalNotes.push({
      authorId: new Types.ObjectId(actor.userId),
      authorName: actorName,
      note: input.note.trim(),
      createdAt: new Date(),
    });
    await doc.save();
    return this.getShipmentById(id);
  }

  async updateShipmentChecklistItem(
    shipmentId: string,
    itemCode: string,
    input: ShipmentChecklistItemUpdateInput,
    actor: CrmActor,
  ): Promise<ShipmentDto> {
    if (!actor.userId) {
      throw new AppError(401, 'UNAUTHORIZED', 'Authenticated user required');
    }

    const shipment = await ShipmentModel.findById(shipmentId);
    if (!shipment) {
      throw new AppError(404, 'SHIPMENT_NOT_FOUND', 'Shipment not found');
    }

    const target = shipment.checklist.find((i) => i.code === itemCode);
    if (!target) {
      throw new AppError(
        404,
        'CHECKLIST_ITEM_NOT_FOUND',
        `Checklist item "${itemCode}" not found on shipment`,
      );
    }

    const actorName = actor.fullName ?? actor.email ?? 'JD Enterprises Admin';
    const now = new Date();
    target.status = input.status;
    if (input.documentId !== undefined) {
      target.documentId = input.documentId ? new Types.ObjectId(input.documentId) : null;
    }
    if (input.notes !== undefined) {
      target.notes = input.notes.trim() || undefined;
    }
    if (input.required !== undefined) {
      target.required = input.required;
    }
    target.updatedBy = new Types.ObjectId(actor.userId);
    target.updatedByName = actorName;
    target.updatedAt = now;

    if (target.documentId) {
      await DocumentModel.findByIdAndUpdate(target.documentId, {
        $set: { checklistStatus: input.status },
      });
    }

    shipment.activities.push({
      eventType: 'checklist_updated',
      summary: `Checklist "${target.label}" updated to ${input.status}`,
      actorUserId: new Types.ObjectId(actor.userId),
      actorEmail: actor.email ?? null,
      actorName,
      createdAt: now,
    });
    shipment.updatedBy = new Types.ObjectId(actor.userId);
    await shipment.save();

    return this.getShipmentById(shipmentId);
  }

  async generateShipmentPdf(
    shipmentId: string,
    docType: 'commercial_invoice' | 'packing_list' | 'shipping_instructions',
    input: ShipmentPdfGenerateInput,
    actor: CrmActor,
  ): Promise<{
    shipment: ShipmentDto;
    documentId: string;
    filename: string;
    documentNumber: string;
    buffer: Buffer;
  }> {
    if (!actor.userId) {
      throw new AppError(401, 'UNAUTHORIZED', 'Authenticated user required');
    }

    const shipment = await ShipmentModel.findById(shipmentId);
    if (!shipment) {
      throw new AppError(404, 'SHIPMENT_NOT_FOUND', 'Shipment not found');
    }

    const [order, buyer] = await Promise.all([
      OrderModel.findById(shipment.orderId),
      BuyerModel.findById(shipment.buyerId),
    ]);
    if (!order || !buyer) {
      throw new AppError(404, 'ORDER_NOT_FOUND', 'Linked order or buyer not found');
    }

    const snap = order.commercialSnapshot;
    const summary = computeExportPackingSummary(snap.items, {
      packagesCount: input.packagesCount ?? shipment.packagesCount,
      netWeightKg: input.netWeightKg ?? shipment.netWeightKg,
      grossWeightKg: input.grossWeightKg ?? shipment.grossWeightKg,
    });

    shipment.packagesCount = summary.estimatedPackagesCount;
    shipment.netWeightKg = summary.netWeightKg;
    shipment.grossWeightKg = summary.grossWeightKg;

    let docNumber = input.documentNumber?.trim() || '';
    if (!docNumber) {
      if (docType === 'commercial_invoice') {
        docNumber =
          shipment.commercialInvoiceNumber ||
          (await this.nextSequence('commercialInvoiceNumber', 'JDE-CI'));
        shipment.commercialInvoiceNumber = docNumber;
      } else if (docType === 'packing_list') {
        docNumber =
          shipment.packingListNumber ||
          (await this.nextSequence('packingListNumber', 'JDE-PL'));
        shipment.packingListNumber = docNumber;
      } else {
        docNumber = `SI-${shipment.shipmentNumber}`;
      }
    } else if (docType === 'commercial_invoice') {
      shipment.commercialInvoiceNumber = docNumber;
    } else if (docType === 'packing_list') {
      shipment.packingListNumber = docNumber;
    }

    const pdfInput = {
      docNumber,
      issueDate: new Date(),
      shipmentNumber: shipment.shipmentNumber,
      orderNumber: order.orderNumber,
      quoteNumber: snap.quoteNumber ?? null,
      poReference: order.poReference,
      incoterm: shipment.incoterm ?? snap.incoterm,
      portOfLoading: shipment.portOfLoading || snap.portOfLoading,
      destinationPort: shipment.destinationPort || snap.destinationPort,
      destinationCountry:
        shipment.destinationCountry || snap.destinationCountry || buyer.country,
      shippingLine: shipment.shippingLine,
      vesselName: shipment.vesselName,
      voyageNumber: shipment.voyageNumber,
      bookingReference: shipment.bookingReference,
      containerType: shipment.containerType,
      containerNumbers: shipment.containerNumbers,
      sealNumbers: shipment.sealNumbers,
      billOfLadingNumber: shipment.billOfLadingNumber,
      buyer: {
        companyName: buyer.companyName,
        primaryEmail: buyer.primaryEmail,
        phone: buyer.phone,
        country: buyer.country,
        city: buyer.city,
        address: buyer.address,
      },
      consigneeName: input.consigneeName,
      consigneeAddress: input.consigneeAddress,
      notifyParty: input.notifyParty,
      hsCode: input.hsCode,
      marksAndNumbers: input.marksAndNumbers,
      specialInstructions: input.specialInstructions || shipment.shippingInstructionsNotes,
      items: snap.items.map((it) => ({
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
      currency: snap.currency,
      subtotal: snap.subtotal,
      packagingCharges: snap.packagingCharges,
      freightCharges: snap.freightCharges,
      insuranceCharges: snap.insuranceCharges,
      otherCharges: snap.otherCharges.map((c) => ({ label: c.label, amount: c.amount })),
      totalAmount: snap.totalAmount,
      paymentTerms: snap.paymentTerms,
      deliveryTerms: snap.deliveryTerms,
      packagesCount: summary.estimatedPackagesCount,
      netWeightKg: summary.netWeightKg,
      grossWeightKg: summary.grossWeightKg,
    };

    const buffer =
      docType === 'commercial_invoice'
        ? await this.pdfService.generateCommercialInvoicePdf(pdfInput)
        : docType === 'packing_list'
          ? await this.pdfService.generatePackingListPdf(pdfInput)
          : await this.pdfService.generateShippingInstructionsPdf(pdfInput);

    const filename = `${docType.replace(/_/g, '-')}-${docNumber}.pdf`;
    const stored = await this.storage.uploadObject({
      scope: 'private',
      folder: `shipments/${shipment.shipmentNumber.toLowerCase()}`,
      originalFilename: filename,
      buffer,
      contentType: 'application/pdf',
    });

    const visibility: DocumentVisibility =
      input.visibility ??
      (docType === 'shipping_instructions' ? 'admin_only' : 'buyer_authorized');

    const titleMap: Record<typeof docType, string> = {
      commercial_invoice: `Commercial Invoice ${docNumber}`,
      packing_list: `Packing List ${docNumber}`,
      shipping_instructions: `Shipping Instructions ${docNumber}`,
    };

    const docRecord = await DocumentModel.create({
      title: titleMap[docType],
      category: docType,
      visibility,
      buyerId: buyer._id,
      orderId: order._id,
      shipmentId: shipment._id,
      storageDriver: stored.storageDriver,
      storageKey: stored.storageKey,
      originalFilename: filename,
      mimeType: 'application/pdf',
      sizeBytes: stored.sizeBytes,
      checksumSha256: crypto.createHash('sha256').update(buffer).digest('hex'),
      checklistStatus: 'verified',
      uploadedBy: new Types.ObjectId(actor.userId),
    });

    const now = new Date();
    const actorName = actor.fullName ?? actor.email ?? 'JD Enterprises Admin';

    const matchedItem = shipment.checklist.find(
      (i) => i.code === docType || i.category === docType,
    );
    if (matchedItem) {
      matchedItem.documentId = docRecord._id;
      matchedItem.status = 'verified';
      matchedItem.updatedBy = new Types.ObjectId(actor.userId);
      matchedItem.updatedByName = actorName;
      matchedItem.updatedAt = now;
    }

    shipment.activities.push({
      eventType: 'export_pdf_generated',
      summary: `Generated ${titleMap[docType]} (${visibility === 'buyer_authorized' ? 'Shared with Buyer' : 'Admin Only'})`,
      actorUserId: new Types.ObjectId(actor.userId),
      actorEmail: actor.email ?? null,
      actorName,
      createdAt: now,
    });
    shipment.updatedBy = new Types.ObjectId(actor.userId);
    await shipment.save();

    if (visibility === 'buyer_authorized') {
      const buyerUsers = await this.findBuyerUserIdentities(buyer._id);
      await this.notifications.notifyExportDocumentShared({
        shipmentId: String(shipment._id),
        shipmentNumber: shipment.shipmentNumber,
        orderNumber: order.orderNumber,
        buyerId: String(buyer._id),
        buyerCompany: buyer.companyName,
        buyerEmail: buyer.primaryEmail,
        buyerUserIds: buyerUsers,
        documentTitle: titleMap[docType],
        category: docType,
      });
    }

    return {
      shipment: await this.getShipmentById(shipmentId),
      documentId: String(docRecord._id),
      filename,
      documentNumber: docNumber,
      buffer,
    };
  }

  async listDocuments(
    query: DocumentQueryInput,
    options: { buyerScopeId?: string } = {},
  ): Promise<{
    items: ExportDocumentCenterItemDto[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }> {
    const filter: Record<string, unknown> = {};
    if (options.buyerScopeId) {
      filter.buyerId = new Types.ObjectId(options.buyerScopeId);
      filter.visibility = 'buyer_authorized';
    } else {
      if (query.buyerId) filter.buyerId = new Types.ObjectId(query.buyerId);
      if (query.visibility !== 'all') filter.visibility = query.visibility;
    }

    if (query.orderId) filter.orderId = new Types.ObjectId(query.orderId);
    if (query.shipmentId) filter.shipmentId = new Types.ObjectId(query.shipmentId);
    if (query.category !== 'all') filter.category = query.category;
    if (query.checklistStatus !== 'all') filter.checklistStatus = query.checklistStatus;
    if (query.search) {
      const rx = new RegExp(escapeRegex(query.search), 'i');
      filter.$or = [{ title: rx }, { originalFilename: rx }];
    }

    const skip = (query.page - 1) * query.limit;
    const [docs, total] = await Promise.all([
      DocumentModel.find(filter)
        .populate('buyerId', 'companyName')
        .populate('orderId', 'orderNumber')
        .populate('shipmentId', 'shipmentNumber')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(query.limit)
        .lean(),
      DocumentModel.countDocuments(filter),
    ]);

    const items: ExportDocumentCenterItemDto[] = docs.map((d) => {
      const buyerRef = d.buyerId as unknown as { _id: Types.ObjectId; companyName: string } | null;
      const orderRef = d.orderId as unknown as { _id: Types.ObjectId; orderNumber: string } | null;
      const shipmentRef = d.shipmentId as unknown as {
        _id: Types.ObjectId;
        shipmentNumber: string;
      } | null;
      return {
        id: String(d._id),
        title: d.title,
        category: d.category,
        visibility: d.visibility,
        checklistStatus: (d.checklistStatus as DocumentChecklistStatus) ?? 'pending',
        originalFilename: d.originalFilename,
        mimeType: d.mimeType,
        sizeBytes: d.sizeBytes,
        buyer: buyerRef ? { id: String(buyerRef._id), companyName: buyerRef.companyName } : null,
        order: orderRef ? { id: String(orderRef._id), orderNumber: orderRef.orderNumber } : null,
        shipment: shipmentRef
          ? { id: String(shipmentRef._id), shipmentNumber: shipmentRef.shipmentNumber }
          : null,
        rfqId: d.rfqId ? String(d.rfqId) : null,
        quotationId: d.quotationId ? String(d.quotationId) : null,
        createdAt: ((d as { createdAt?: Date }).createdAt ?? new Date()).toISOString(),
        updatedAt: ((d as { updatedAt?: Date }).updatedAt ?? new Date()).toISOString(),
      };
    });

    return {
      items,
      total,
      page: query.page,
      limit: query.limit,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    };
  }

  async uploadExportDocument(
    file: Express.Multer.File,
    input: ExportDocumentUploadInput,
    actor: CrmActor,
  ): Promise<ExportDocumentCenterItemDto> {
    if (!actor.userId) {
      throw new AppError(401, 'UNAUTHORIZED', 'Authenticated user required');
    }

    let buyerId: Types.ObjectId | null = input.buyerId ? new Types.ObjectId(input.buyerId) : null;
    let orderId: Types.ObjectId | null = input.orderId ? new Types.ObjectId(input.orderId) : null;
    const shipmentId: Types.ObjectId | null = input.shipmentId
      ? new Types.ObjectId(input.shipmentId)
      : null;

    let linkedShipment = shipmentId ? await ShipmentModel.findById(shipmentId) : null;
    if (shipmentId && !linkedShipment) {
      throw new AppError(404, 'SHIPMENT_NOT_FOUND', 'Linked shipment not found');
    }
    if (linkedShipment) {
      orderId = linkedShipment.orderId;
      buyerId = linkedShipment.buyerId;
    } else if (orderId) {
      const ord = await OrderModel.findById(orderId).select('buyerId');
      if (!ord) throw new AppError(404, 'ORDER_NOT_FOUND', 'Linked export order not found');
      buyerId = ord.buyerId;
    }

    const folder = linkedShipment
      ? `shipments/${linkedShipment.shipmentNumber.toLowerCase()}`
      : 'export-documents';

    const stored = await this.storage.uploadObject({
      scope: 'private',
      folder,
      originalFilename: file.originalname,
      buffer: file.buffer,
      contentType: file.mimetype,
    });

    const created = await DocumentModel.create({
      title: input.title?.trim() || file.originalname,
      category: input.category,
      visibility: input.visibility,
      buyerId,
      orderId,
      shipmentId,
      storageDriver: stored.storageDriver,
      storageKey: stored.storageKey,
      originalFilename: file.originalname,
      mimeType: file.mimetype,
      sizeBytes: stored.sizeBytes,
      checksumSha256: crypto.createHash('sha256').update(file.buffer).digest('hex'),
      checklistStatus: input.checklistStatus,
      uploadedBy: new Types.ObjectId(actor.userId),
    });

    if (linkedShipment) {
      const now = new Date();
      const actorName = actor.fullName ?? actor.email ?? 'JD Enterprises Admin';
      const checklistItem = linkedShipment.checklist.find(
        (i) =>
          (input.checklistItemCode && i.code === input.checklistItemCode) ||
          i.category === input.category,
      );
      if (checklistItem) {
        checklistItem.documentId = created._id;
        checklistItem.status = input.checklistStatus;
        checklistItem.updatedBy = new Types.ObjectId(actor.userId);
        checklistItem.updatedByName = actorName;
        checklistItem.updatedAt = now;
      }
      linkedShipment.activities.push({
        eventType: 'export_document_uploaded',
        summary: `Uploaded "${created.title}" (${created.category}, ${created.visibility})`,
        actorUserId: new Types.ObjectId(actor.userId),
        actorEmail: actor.email ?? null,
        actorName,
        createdAt: now,
      });
      await linkedShipment.save();

      if (input.visibility === 'buyer_authorized' && buyerId) {
        const [orderDoc, buyerDoc] = await Promise.all([
          orderId ? OrderModel.findById(orderId).select('orderNumber') : null,
          BuyerModel.findById(buyerId).select('companyName primaryEmail'),
        ]);
        if (buyerDoc) {
          const buyerUsers = await this.findBuyerUserIdentities(buyerDoc._id);
          await this.notifications.notifyExportDocumentShared({
            shipmentId: String(linkedShipment._id),
            shipmentNumber: linkedShipment.shipmentNumber,
            orderNumber: orderDoc?.orderNumber ?? 'EXPORT-ORDER',
            buyerId: String(buyerDoc._id),
            buyerCompany: buyerDoc.companyName,
            buyerEmail: buyerDoc.primaryEmail,
            buyerUserIds: buyerUsers,
            documentTitle: created.title,
            category: created.category,
          });
        }
      }
    }

    const fetched = await DocumentModel.findById(created._id)
      .populate('buyerId', 'companyName')
      .populate('orderId', 'orderNumber')
      .populate('shipmentId', 'shipmentNumber')
      .lean();

    const buyerRef = fetched?.buyerId as unknown as { _id: Types.ObjectId; companyName: string } | null;
    const orderRef = fetched?.orderId as unknown as { _id: Types.ObjectId; orderNumber: string } | null;
    const shipRef = fetched?.shipmentId as unknown as {
      _id: Types.ObjectId;
      shipmentNumber: string;
    } | null;

    return {
      id: String(created._id),
      title: created.title,
      category: created.category,
      visibility: created.visibility,
      checklistStatus: created.checklistStatus as DocumentChecklistStatus,
      originalFilename: created.originalFilename,
      mimeType: created.mimeType,
      sizeBytes: created.sizeBytes,
      buyer: buyerRef ? { id: String(buyerRef._id), companyName: buyerRef.companyName } : null,
      order: orderRef ? { id: String(orderRef._id), orderNumber: orderRef.orderNumber } : null,
      shipment: shipRef ? { id: String(shipRef._id), shipmentNumber: shipRef.shipmentNumber } : null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }

  async updateDocumentChecklist(
    docId: string,
    input: DocumentChecklistUpdateInput,
    actor: CrmActor,
  ): Promise<ExportDocumentCenterItemDto> {
    if (!Types.ObjectId.isValid(docId)) {
      throw new AppError(400, 'INVALID_ID', 'Invalid document ID');
    }

    const doc = await DocumentModel.findById(docId);
    if (!doc) {
      throw new AppError(404, 'DOCUMENT_NOT_FOUND', 'Export document not found');
    }

    const prevVisibility = doc.visibility;
    if (input.checklistStatus !== undefined) doc.checklistStatus = input.checklistStatus;
    if (input.visibility !== undefined) doc.visibility = input.visibility;
    if (input.title !== undefined) doc.title = input.title.trim();
    await doc.save();

    if (doc.shipmentId) {
      const shipment = await ShipmentModel.findById(doc.shipmentId);
      if (shipment) {
        const actorName = actor.fullName ?? actor.email ?? 'JD Enterprises Admin';
        const now = new Date();
        for (const item of shipment.checklist) {
          if (item.documentId && String(item.documentId) === String(doc._id)) {
            if (input.checklistStatus !== undefined) {
              item.status = input.checklistStatus;
              item.updatedBy = actor.userId ? new Types.ObjectId(actor.userId) : null;
              item.updatedByName = actorName;
              item.updatedAt = now;
            }
          }
        }
        shipment.activities.push({
          eventType: 'document_updated',
          summary: `Document "${doc.title}" updated (checklist=${doc.checklistStatus}, visibility=${doc.visibility})`,
          actorUserId: actor.userId ? new Types.ObjectId(actor.userId) : null,
          actorEmail: actor.email ?? null,
          actorName,
          createdAt: now,
        });
        await shipment.save();

        if (
          prevVisibility !== 'buyer_authorized' &&
          doc.visibility === 'buyer_authorized' &&
          doc.buyerId
        ) {
          const [orderDoc, buyerDoc] = await Promise.all([
            doc.orderId ? OrderModel.findById(doc.orderId).select('orderNumber') : null,
            BuyerModel.findById(doc.buyerId).select('companyName primaryEmail'),
          ]);
          if (buyerDoc) {
            const buyerUsers = await this.findBuyerUserIdentities(buyerDoc._id);
            await this.notifications.notifyExportDocumentShared({
              shipmentId: String(shipment._id),
              shipmentNumber: shipment.shipmentNumber,
              orderNumber: orderDoc?.orderNumber ?? 'EXPORT-ORDER',
              buyerId: String(buyerDoc._id),
              buyerCompany: buyerDoc.companyName,
              buyerEmail: buyerDoc.primaryEmail,
              buyerUserIds: buyerUsers,
              documentTitle: doc.title,
              category: doc.category,
            });
          }
        }
      }
    }

    const hydrated = await DocumentModel.findById(doc._id)
      .populate('buyerId', 'companyName')
      .populate('orderId', 'orderNumber')
      .populate('shipmentId', 'shipmentNumber')
      .lean();

    const buyerRef = hydrated?.buyerId as unknown as {
      _id: Types.ObjectId;
      companyName: string;
    } | null;
    const orderRef = hydrated?.orderId as unknown as {
      _id: Types.ObjectId;
      orderNumber: string;
    } | null;
    const shipRef = hydrated?.shipmentId as unknown as {
      _id: Types.ObjectId;
      shipmentNumber: string;
    } | null;

    return {
      id: String(doc._id),
      title: doc.title,
      category: doc.category,
      visibility: doc.visibility,
      checklistStatus: doc.checklistStatus as DocumentChecklistStatus,
      originalFilename: doc.originalFilename,
      mimeType: doc.mimeType,
      sizeBytes: doc.sizeBytes,
      buyer: buyerRef ? { id: String(buyerRef._id), companyName: buyerRef.companyName } : null,
      order: orderRef ? { id: String(orderRef._id), orderNumber: orderRef.orderNumber } : null,
      shipment: shipRef ? { id: String(shipRef._id), shipmentNumber: shipRef.shipmentNumber } : null,
      createdAt: ((hydrated as { createdAt?: Date } | null)?.createdAt ?? new Date()).toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }

  async downloadPrivateDocument(
    docId: string,
    buyerScopeId?: string,
  ): Promise<{ buffer: Buffer; filename: string; mimeType: string; title: string }> {
    if (!Types.ObjectId.isValid(docId)) {
      throw new AppError(400, 'INVALID_ID', 'Invalid document ID');
    }

    const doc = await DocumentModel.findById(docId);
    if (!doc) {
      throw new AppError(404, 'DOCUMENT_NOT_FOUND', 'Export document not found');
    }

    if (buyerScopeId) {
      if (
        !doc.buyerId ||
        String(doc.buyerId) !== buyerScopeId ||
        doc.visibility !== 'buyer_authorized'
      ) {
        throw new AppError(
          403,
          'FORBIDDEN',
          'You are not authorized to download this document',
        );
      }
    }

    if (doc.storageKey.startsWith('public/')) {
      const fileObj = await this.storage.readPublicObject(doc.storageKey);
      return {
        buffer: fileObj.buffer,
        filename: doc.originalFilename,
        mimeType: doc.mimeType || fileObj.contentType,
        title: doc.title,
      };
    }

    const fileObj = await this.storage.readPrivateObject(doc.storageKey);
    return {
      buffer: fileObj.buffer,
      filename: doc.originalFilename,
      mimeType: doc.mimeType || fileObj.contentType,
      title: doc.title,
    };
  }

  async deleteDocument(docId: string, actor: CrmActor): Promise<{ deleted: true; id: string }> {
    if (!Types.ObjectId.isValid(docId)) {
      throw new AppError(400, 'INVALID_ID', 'Invalid document ID');
    }

    const doc = await DocumentModel.findById(docId);
    if (!doc) {
      throw new AppError(404, 'DOCUMENT_NOT_FOUND', 'Document not found');
    }

    if (doc.shipmentId) {
      const shipment = await ShipmentModel.findById(doc.shipmentId);
      if (shipment) {
        for (const item of shipment.checklist) {
          if (item.documentId && String(item.documentId) === docId) {
            item.documentId = null;
            if (item.status !== 'not_applicable') {
              item.status = 'pending';
            }
          }
        }
        shipment.activities.push({
          eventType: 'document_deleted',
          summary: `Export document "${doc.title}" deleted`,
          actorUserId: actor.userId ? new Types.ObjectId(actor.userId) : null,
          actorEmail: actor.email ?? null,
          actorName: actor.fullName ?? actor.email ?? 'Admin',
          createdAt: new Date(),
        });
        await shipment.save();
      }
    }

    await this.storage.deleteObject(doc.storageKey);
    await doc.deleteOne();

    return { deleted: true, id: docId };
  }

  async exportShipmentsCsv(query: ShipmentQueryInput): Promise<string> {
    const res = await this.listShipments({ ...query, page: 1, limit: 100 });
    const headers = [
      'Shipment No',
      'Order No',
      'Buyer',
      'Status',
      'POL',
      'POD',
      'Shipping Line',
      'Vessel',
      'Containers',
      'B/L Number',
      'Tracking Ref',
      'ETD',
      'ETA',
      'Commercial Invoice',
      'Packing List',
    ];
    const rows = res.items.map((s) =>
      [
        s.shipmentNumber,
        s.order.orderNumber,
        s.buyer.companyName,
        SHIPMENT_STATUS_LABELS[s.status] ?? s.status,
        s.portOfLoading,
        s.destinationPort,
        s.shippingLine ?? '',
        s.vesselName ?? '',
        s.containerNumbers.join('; '),
        s.billOfLadingNumber ?? '',
        s.trackingReference ?? '',
        s.estimatedDeparture ? s.estimatedDeparture.slice(0, 10) : '',
        s.estimatedArrival ? s.estimatedArrival.slice(0, 10) : '',
        s.commercialInvoiceNumber ?? '',
        s.packingListNumber ?? '',
      ]
        .map(escapeCsvCell)
        .join(','),
    );
    return [headers.map(escapeCsvCell).join(','), ...rows].join('\r\n');
  }
}
