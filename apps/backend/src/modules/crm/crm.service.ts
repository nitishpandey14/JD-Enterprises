import crypto from 'node:crypto';
import type {
  CrmConfigData,
  CrmDashboardKpis,
  CrmLeadScoringCriteria,
  CrmTimelineEvent,
  DuplicateBuyerCandidate,
  EnquiryPriority,
  EnquirySource,
  EnquiryStatus,
  LeadStage,
} from '@jd/shared';
import {
  BuyerModel,
  CmsSiteSettingsModel,
  DEFAULT_CRM_CONFIG,
  DocumentModel,
  EnquiryModel,
  NotificationModel,
  OrderModel,
  ProductModel,
  QuotationModel,
  RfqModel,
  RoleModel,
  UserModel,
  type BuyerDocument,
  type EnquiryDocument,
} from '@jd/database';
import type {
  AdminEnquiryCreateInput,
  AdminEnquiryUpdateInput,
  BuyerCreateInput,
  BuyerUpdateInput,
  CrmConfigUpdateInput,
  EnquiryConvertToBuyerInput,
  PublicEnquiryInput,
} from '@jd/validators';
import type { AppEnv } from '../../config/env.js';
import { AppError } from '../../middleware/errorHandler.js';
import { CrmNotificationsService } from '../../services/crm-notifications.service.js';
import type { EmailService } from '../../services/email.service.js';
import { hashPassword } from '../../utils/crypto.js';
import { buildSafeCsvBuffer, buildSafeXlsxBuffer } from '../../utils/export-builder.js';

export interface CrmActor {
  userId?: string | null;
  email?: string | null;
  fullName?: string | null;
}

const PUBLIC_EMAIL_DOMAINS = new Set([
  'gmail.com',
  'yahoo.com',
  'hotmail.com',
  'outlook.com',
  'icloud.com',
  'aol.com',
  'proton.me',
  'protonmail.com',
]);

function clonePlain<T>(val: T): T {
  return JSON.parse(JSON.stringify(val)) as T;
}

function normalizeCompanyKey(name: string): string {
  return name
    .toLowerCase()
    .replace(
      /\b(llc|ltd|limited|pvt|private|inc|corp|co|gmbh|fzco|fze|trading|traders|enterprises|imports|exports|group|international|intl|foods|foodstuff|commodities)\b/g,
      '',
    )
    .replace(/[^a-z0-9]/g, '');
}

function normalizePhoneTail(phone?: string): string {
  if (!phone) return '';
  const digits = phone.replace(/\D/g, '');
  return digits.length >= 8 ? digits.slice(-9) : '';
}

function escapeRegExp(val: string): string {
  return val.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function computeLeadScore(
  input: {
    companyName?: string;
    email?: string;
    phone?: string;
    type?: 'general' | 'rfq';
    source?: EnquirySource;
    quantity?: string;
    destinationPort?: string;
    preferredIncoterm?: string;
    packagingRequirement?: string;
    message?: string;
    priority?: EnquiryPriority;
  },
  criteria: CrmLeadScoringCriteria,
): {
  score: number;
  breakdown: Array<{ key: string; label: string; points: number }>;
  qualifies: boolean;
} {
  const breakdown: Array<{ key: string; label: string; points: number }> = [];

  const emailDomain = input.email?.split('@')[1]?.toLowerCase() ?? '';
  if (
    (input.companyName?.trim().length ?? 0) >= 2 &&
    emailDomain &&
    !PUBLIC_EMAIL_DOMAINS.has(emailDomain)
  ) {
    breakdown.push({
      key: 'work_email',
      label: 'Corporate domain & company provided',
      points: criteria.hasCompanyAndWorkEmail,
    });
  }

  if ((input.phone?.replace(/\D/g, '').length ?? 0) >= 7) {
    breakdown.push({
      key: 'phone',
      label: 'Direct phone/WhatsApp provided',
      points: criteria.hasPhoneNumber,
    });
  }

  if (
    input.type === 'rfq' ||
    input.source === 'website_rfq' ||
    input.source === 'website_product'
  ) {
    breakdown.push({
      key: 'rfq_intent',
      label: 'Direct RFQ or commodity-specific enquiry',
      points: criteria.isRfqOrProductEnquiry,
    });
  }

  if (input.quantity && input.quantity.trim().length > 0) {
    breakdown.push({
      key: 'quantity',
      label: 'Estimated order volume provided',
      points: criteria.hasQuantitySpecified,
    });
  }

  if (
    (input.destinationPort && input.destinationPort.trim().length > 0) ||
    Boolean(input.preferredIncoterm)
  ) {
    breakdown.push({
      key: 'logistics',
      label: 'Destination port or Incoterm specified',
      points: criteria.hasDestinationPortOrIncoterm,
    });
  }

  if (input.packagingRequirement && input.packagingRequirement.trim().length > 0) {
    breakdown.push({
      key: 'packaging',
      label: 'Packaging specification included',
      points: criteria.hasPackagingDetails,
    });
  }

  if ((input.message?.trim().length ?? 0) >= 40) {
    breakdown.push({
      key: 'detail',
      label: 'Detailed commercial specification notes',
      points: criteria.hasDetailedMessage,
    });
  }

  if (input.priority === 'high' || input.priority === 'urgent') {
    breakdown.push({
      key: 'priority',
      label: 'High/Urgent priority flag',
      points: criteria.highPriorityOrUrgentBonus,
    });
  }

  const rawSum = breakdown.reduce((acc, item) => acc + item.points, 0);
  const score = Math.min(100, Math.max(0, rawSum));

  return {
    score,
    breakdown,
    qualifies: score >= criteria.qualifiedThreshold,
  };
}

function mapEnquiryDto(doc: EnquiryDocument) {
  const assigneeObj = doc.assignedTo as unknown as {
    _id?: unknown;
    fullName?: string;
    email?: string;
  } | null;
  const buyerObj = doc.buyerId as unknown as {
    _id?: unknown;
    companyName?: string;
    primaryEmail?: string;
    onboardingStatus?: string;
  } | null;
  const productObj = doc.productId as unknown as {
    _id?: unknown;
    name?: string;
    slug?: string;
  } | null;
  const dupList = Array.isArray(doc.potentialDuplicateBuyerIds)
    ? (doc.potentialDuplicateBuyerIds as unknown as Array<{
        _id?: unknown;
        companyName?: string;
        primaryEmail?: string;
        country?: string;
      }>)
    : [];

  return {
    id: String(doc._id),
    referenceCode: doc.referenceCode,
    type: doc.type,
    source: doc.source,
    priority: doc.priority,
    companyName: doc.companyName,
    contactName: doc.contactName,
    email: doc.email,
    phone: doc.phone,
    country: doc.country,
    productInterest: doc.productInterest,
    product:
      productObj && productObj.name
        ? { id: String(productObj._id), name: productObj.name, slug: productObj.slug ?? '' }
        : null,
    quantity: doc.quantity,
    packagingRequirement: doc.packagingRequirement,
    preferredIncoterm: doc.preferredIncoterm,
    destinationPort: doc.destinationPort,
    message: doc.message,
    attachments: (doc.attachments ?? []).map((a) => ({
      documentId: a.documentId ? String(a.documentId) : null,
      filename: a.filename,
      mimeType: a.mimeType,
      sizeBytes: a.sizeBytes,
    })),
    status: doc.status,
    leadStage: doc.leadStage,
    leadScore: doc.leadScore,
    leadScoreBreakdown: doc.leadScoreBreakdown ?? [],
    assignedTo:
      assigneeObj && assigneeObj.email
        ? {
            id: String(assigneeObj._id),
            fullName: assigneeObj.fullName ?? assigneeObj.email,
            email: assigneeObj.email,
          }
        : doc.assignedTo
          ? { id: String(doc.assignedTo), fullName: '', email: '' }
          : null,
    buyer:
      buyerObj && buyerObj.companyName
        ? {
            id: String(buyerObj._id),
            companyName: buyerObj.companyName,
            primaryEmail: buyerObj.primaryEmail ?? '',
            onboardingStatus: buyerObj.onboardingStatus ?? 'lead',
          }
        : doc.buyerId
          ? {
              id: String(doc.buyerId),
              companyName: '',
              primaryEmail: '',
              onboardingStatus: 'lead',
            }
          : null,
    potentialDuplicateBuyers: dupList
      .filter((b) => b && (b.companyName || b._id))
      .map((b) => ({
        id: String(b._id ?? b),
        companyName: b.companyName ?? '',
        primaryEmail: b.primaryEmail ?? '',
        country: b.country ?? '',
      })),
    followUpAt: doc.followUpAt ? doc.followUpAt.toISOString() : null,
    followUpNote: doc.followUpNote,
    followUpCompletedAt: doc.followUpCompletedAt ? doc.followUpCompletedAt.toISOString() : null,
    followUpReminderSentAt: doc.followUpReminderSentAt
      ? doc.followUpReminderSentAt.toISOString()
      : null,
    qualifiedAt: doc.qualifiedAt ? doc.qualifiedAt.toISOString() : null,
    convertedAt: doc.convertedAt ? doc.convertedAt.toISOString() : null,
    lostReason: doc.lostReason,
    archivedAt: doc.archivedAt ? doc.archivedAt.toISOString() : null,
    internalNotes: (doc.internalNotes ?? []).map((n) => ({
      authorId: String(n.authorId),
      authorName: n.authorName ?? 'Staff',
      note: n.note,
      createdAt: n.createdAt ? n.createdAt.toISOString() : new Date().toISOString(),
    })),
    activitiesCount: doc.activities?.length ?? 0,
    createdAt: (doc.get('createdAt') as Date | undefined)?.toISOString() ?? new Date().toISOString(),
    updatedAt: (doc.get('updatedAt') as Date | undefined)?.toISOString() ?? new Date().toISOString(),
  };
}

function mapBuyerDto(doc: BuyerDocument) {
  const ownerObj = doc.accountOwnerId as unknown as {
    _id?: unknown;
    fullName?: string;
    email?: string;
  } | null;

  return {
    id: String(doc._id),
    companyName: doc.companyName,
    country: doc.country,
    region: doc.region,
    city: doc.city,
    address: doc.address,
    primaryEmail: doc.primaryEmail,
    phone: doc.phone,
    website: doc.website,
    businessType: doc.businessType,
    classification: doc.classification,
    productInterests: doc.productInterests ?? [],
    preferredPackaging: doc.preferredPackaging ?? [],
    destinationPorts: doc.destinationPorts ?? [],
    communicationPreference: doc.communicationPreference ?? 'email',
    accountOwner:
      ownerObj && ownerObj.email
        ? {
            id: String(ownerObj._id),
            fullName: ownerObj.fullName ?? ownerObj.email,
            email: ownerObj.email,
          }
        : null,
    leadSource: doc.leadSource,
    convertedFromEnquiryId: doc.convertedFromEnquiryId
      ? String(doc.convertedFromEnquiryId)
      : null,
    contacts: doc.contacts ?? [],
    preferredIncoterms: doc.preferredIncoterms,
    preferredCurrency: doc.preferredCurrency,
    onboardingStatus: doc.onboardingStatus,
    notes: (doc.notes ?? []).map((n) => ({
      authorId: String(n.authorId),
      authorName: n.authorName ?? 'Staff',
      note: n.note,
      createdAt: n.createdAt ? n.createdAt.toISOString() : new Date().toISOString(),
    })),
    communicationLogs: (doc.communicationLogs ?? []).map((l) => ({
      authorId: String(l.authorId),
      authorName: l.authorName ?? 'Staff',
      channel: l.channel,
      summary: l.summary,
      createdAt: l.createdAt ? l.createdAt.toISOString() : new Date().toISOString(),
    })),
    archivedAt: doc.archivedAt ? doc.archivedAt.toISOString() : null,
    createdAt: (doc.get('createdAt') as Date | undefined)?.toISOString() ?? new Date().toISOString(),
    updatedAt: (doc.get('updatedAt') as Date | undefined)?.toISOString() ?? new Date().toISOString(),
  };
}

export class CrmService {
  private readonly notifications: CrmNotificationsService;

  constructor(env: AppEnv, emailService: EmailService) {
    this.notifications = new CrmNotificationsService(env, emailService);
  }

  async getCrmConfig(): Promise<CrmConfigData> {
    const doc = await CmsSiteSettingsModel.findOne({ key: 'crm' });
    if (!doc) {
      return clonePlain(DEFAULT_CRM_CONFIG);
    }
    return clonePlain(doc.publishedData as unknown as CrmConfigData);
  }

  async updateCrmConfig(input: CrmConfigUpdateInput, actor: CrmActor): Promise<CrmConfigData> {
    const current = await this.getCrmConfig();
    const updated: CrmConfigData = {
      enquiryStatuses: input.enquiryStatuses
        ? [...input.enquiryStatuses].sort((a, b) => a.sortOrder - b.sortOrder)
        : current.enquiryStatuses,
      scoringCriteria: input.scoringCriteria ?? current.scoringCriteria,
      autoAssignFollowUpHours:
        input.autoAssignFollowUpHours ?? current.autoAssignFollowUpHours,
    };

    await CmsSiteSettingsModel.findOneAndUpdate(
      { key: 'crm' },
      {
        $set: {
          draftData: updated as unknown as Record<string, unknown>,
          publishedData: updated as unknown as Record<string, unknown>,
          status: 'published',
          publishedAt: new Date(),
          updatedBy: actor.userId ?? null,
        },
      },
      { upsert: true, new: true },
    );

    return updated;
  }

  private async generateReferenceCode(): Promise<string> {
    const year = new Date().getUTCFullYear();
    const prefix = `JDE-ENQ-${year}-`;
    const latest = await EnquiryModel.findOne({
      referenceCode: new RegExp(`^${escapeRegExp(prefix)}`),
    })
      .sort({ referenceCode: -1 })
      .select('referenceCode');

    let nextSeq = 1;
    if (latest?.referenceCode) {
      const tail = latest.referenceCode.slice(prefix.length);
      const parsed = Number.parseInt(tail, 10);
      if (Number.isFinite(parsed) && parsed >= 1) {
        nextSeq = parsed + 1;
      }
    }
    return `${prefix}${String(nextSeq).padStart(4, '0')}`;
  }

  async findDuplicateBuyers(input: {
    email?: string;
    companyName?: string;
    country?: string;
    phone?: string;
    excludeBuyerId?: string;
  }): Promise<DuplicateBuyerCandidate[]> {
    const allBuyers = await BuyerModel.find({ archivedAt: null }).select(
      'companyName country primaryEmail phone contacts onboardingStatus',
    );
    const normalizedEmail = input.email?.trim().toLowerCase() ?? '';
    const companyKey = input.companyName ? normalizeCompanyKey(input.companyName) : '';
    const countryLower = input.country?.trim().toLowerCase() ?? '';
    const phoneTail = normalizePhoneTail(input.phone);

    const candidates: DuplicateBuyerCandidate[] = [];
    for (const b of allBuyers) {
      if (input.excludeBuyerId && String(b._id) === input.excludeBuyerId) {
        continue;
      }

      const reasons: string[] = [];
      const contactEmails = (b.contacts ?? []).map((c) => c.email.toLowerCase());
      if (
        normalizedEmail &&
        (b.primaryEmail.toLowerCase() === normalizedEmail || contactEmails.includes(normalizedEmail))
      ) {
        reasons.push('Exact email match');
      }

      if (
        companyKey.length >= 3 &&
        normalizeCompanyKey(b.companyName) === companyKey &&
        countryLower &&
        b.country.trim().toLowerCase() === countryLower
      ) {
        reasons.push('Normalized company name & country match');
      }

      const bPhoneTail = normalizePhoneTail(b.phone);
      if (phoneTail && bPhoneTail && phoneTail === bPhoneTail) {
        reasons.push('Matching phone number');
      }

      if (reasons.length > 0) {
        candidates.push({
          id: String(b._id),
          companyName: b.companyName,
          primaryEmail: b.primaryEmail,
          country: b.country,
          phone: b.phone,
          onboardingStatus: b.onboardingStatus,
          matchReasons: reasons,
        });
      }
    }

    return candidates;
  }

  async registerPublicEnquiryAttachment(params: {
    storageDriver: 'local' | 'r2';
    storageKey: string;
    originalFilename: string;
    mimeType: string;
    sizeBytes: number;
    buffer: Buffer;
  }) {
    const checksumSha256 = crypto.createHash('sha256').update(params.buffer).digest('hex');
    const doc = await DocumentModel.create({
      title: `Enquiry Attachment: ${params.originalFilename}`,
      category: 'other',
      visibility: 'admin_only',
      storageDriver: params.storageDriver,
      storageKey: params.storageKey,
      originalFilename: params.originalFilename,
      mimeType: params.mimeType,
      sizeBytes: params.sizeBytes,
      checksumSha256,
      checklistStatus: 'pending',
      uploadedBy: null,
    });

    return {
      documentId: String(doc._id),
      filename: doc.originalFilename,
      mimeType: doc.mimeType,
      sizeBytes: doc.sizeBytes,
    };
  }

  async createEnquiry(
    input: PublicEnquiryInput | AdminEnquiryCreateInput,
    options: { actor?: CrmActor; isAdminEntry?: boolean } = {},
  ) {
    const config = await this.getCrmConfig();
    const resolvedSource: EnquirySource =
      input.source ?? (input.type === 'general' ? 'website_contact' : 'website_rfq');
    const priority: EnquiryPriority =
      'priority' in input && input.priority ? input.priority : 'medium';

    const scoreResult = computeLeadScore(
      {
        companyName: input.companyName,
        email: input.email,
        phone: input.phone,
        type: input.type,
        source: resolvedSource,
        quantity: input.quantity,
        destinationPort: input.destinationPort,
        preferredIncoterm: input.preferredIncoterm,
        packagingRequirement: input.packagingRequirement,
        message: input.message,
        priority,
      },
      config.scoringCriteria,
    );

    const attachmentIds = input.attachmentIds ?? [];
    const attachments: Array<{
      documentId: string;
      filename: string;
      mimeType: string;
      sizeBytes: number;
    }> = [];

    if (attachmentIds.length > 0) {
      const foundDocs = await Promise.all(
        attachmentIds.map((docId) => DocumentModel.findById(docId)),
      );
      for (const doc of foundDocs) {
        if (!doc) continue;
        attachments.push({
          documentId: String(doc._id),
          filename: doc.originalFilename,
          mimeType: doc.mimeType,
          sizeBytes: doc.sizeBytes,
        });
      }
    }

    let resolvedProductId = input.productId ?? null;
    if (!resolvedProductId && input.productInterest) {
      const matchedProduct = await ProductModel.findOne({
        $or: [
          { slug: input.productInterest.trim().toLowerCase() },
          { name: new RegExp(`^${escapeRegExp(input.productInterest.trim())}$`, 'i') },
        ],
      }).select('_id');
      if (matchedProduct) {
        resolvedProductId = String(matchedProduct._id);
      }
    }

    const duplicateCandidates = await this.findDuplicateBuyers({
      email: input.email,
      companyName: input.companyName,
      country: input.country,
      phone: input.phone,
    });

    const leadStage: LeadStage = scoreResult.qualifies ? 'qualified' : 'new';
    const initialStatus: EnquiryStatus =
      'status' in input && input.status ? input.status : 'new';

    const adminInput = options.isAdminEntry ? (input as AdminEnquiryCreateInput) : null;

    let created: EnquiryDocument | null = null;
    for (let attempt = 0; attempt < 4; attempt++) {
      const referenceCode = await this.generateReferenceCode();
      try {
        created = await EnquiryModel.create({
          referenceCode,
          type: input.type,
          source: resolvedSource,
          priority,
          companyName: input.companyName,
          contactName: input.contactName,
          email: input.email.toLowerCase(),
          phone: input.phone,
          country: input.country,
          productInterest: input.productInterest,
          productId: resolvedProductId,
          quantity: input.quantity,
          packagingRequirement: input.packagingRequirement,
          preferredIncoterm: input.preferredIncoterm,
          destinationPort: input.destinationPort,
          message: input.message,
          attachments,
          status: initialStatus,
          leadStage,
          leadScore: scoreResult.score,
          leadScoreBreakdown: scoreResult.breakdown,
          assignedTo: adminInput?.assignedTo ?? null,
          buyerId: adminInput?.buyerId ?? null,
          potentialDuplicateBuyerIds: duplicateCandidates.map((c) => c.id),
          followUpAt: adminInput?.followUpAt ? new Date(adminInput.followUpAt) : null,
          followUpNote: adminInput?.followUpNote,
          qualifiedAt: scoreResult.qualifies ? new Date() : null,
          activities: [
            {
              eventType: 'enquiry_received',
              summary: `Enquiry ${referenceCode} received via ${resolvedSource} (${input.productInterest})`,
              actorUserId: options.actor?.userId ?? null,
              actorEmail: options.actor?.email ?? input.email,
              actorName: options.actor?.fullName ?? input.contactName,
              metadata: {
                source: resolvedSource,
                leadScore: scoreResult.score,
                potentialDuplicatesCount: duplicateCandidates.length,
              },
              createdAt: new Date(),
            },
          ],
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
      throw new AppError(500, 'ENQUIRY_CREATE_FAILED', 'Unable to allocate unique enquiry reference code');
    }

    // Link attachments to enquiryId cleanly
    if (attachments.length > 0) {
      await Promise.all(
        attachments.map((a) =>
          DocumentModel.findByIdAndUpdate(a.documentId, { $set: { enquiryId: created._id } }),
        ),
      );
    }

    await this.notifications.notifyNewEnquiry({
      enquiryId: String(created._id),
      referenceCode: created.referenceCode,
      companyName: created.companyName,
      contactName: created.contactName,
      buyerEmail: created.email,
      country: created.country,
      productInterest: created.productInterest,
      quantity: created.quantity,
      leadScore: created.leadScore,
    });

    await created.populate('assignedTo', 'fullName email');
    await created.populate('buyerId', 'companyName primaryEmail onboardingStatus');
    await created.populate('productId', 'name slug');
    await created.populate('potentialDuplicateBuyerIds', 'companyName primaryEmail country');

    return mapEnquiryDto(created);
  }

  private async applyEnquiryFilters(query: {
    status?: string;
    priority?: string;
    source?: string;
    leadStage?: string;
    type?: string;
    country?: string;
    assignedTo?: string;
    followUpFilter?: string;
    dateFrom?: string;
    dateTo?: string;
    search?: string;
    sortOrder?: 'asc' | 'desc';
  }) {
    const filter: Record<string, unknown> = {};
    if (query.status && query.status !== 'all') filter.status = query.status;
    if (query.priority && query.priority !== 'all') filter.priority = query.priority;
    if (query.source && query.source !== 'all') filter.source = query.source;
    if (query.leadStage && query.leadStage !== 'all') filter.leadStage = query.leadStage;
    if (query.type && query.type !== 'all') filter.type = query.type;
    if (query.country && query.country.trim()) {
      filter.country = new RegExp(escapeRegExp(query.country.trim()), 'i');
    }
    if (query.assignedTo && query.assignedTo !== 'all') {
      if (query.assignedTo === 'unassigned') {
        filter.assignedTo = null;
      } else {
        filter.assignedTo = query.assignedTo;
      }
    }
    if (query.search && query.search.trim()) {
      const pattern = new RegExp(escapeRegExp(query.search.trim()), 'i');
      filter.$or = [
        { referenceCode: pattern },
        { companyName: pattern },
        { contactName: pattern },
        { email: pattern },
        { productInterest: pattern },
        { country: pattern },
        { destinationPort: pattern },
      ];
    }

    const docs = await EnquiryModel.find(filter)
      .populate('assignedTo', 'fullName email')
      .populate('buyerId', 'companyName primaryEmail onboardingStatus')
      .populate('productId', 'name slug')
      .populate('potentialDuplicateBuyerIds', 'companyName primaryEmail country')
      .sort({ createdAt: query.sortOrder === 'asc' ? 1 : -1 });

    // Apply post-fetch filtering cleanly for date ranges & followUp windows (avoids sanitizeFilter $gte issues)
    const nowMs = Date.now();
    const fromMs = query.dateFrom ? new Date(query.dateFrom).getTime() : null;
    const toMs = query.dateTo ? new Date(query.dateTo).getTime() : null;

    return docs.filter((doc) => {
      if (!query.status || query.status === 'all') {
        // Default list excludes archived unless explicitly searching or filtering archived
      }
      const createdMs = ((doc.get('createdAt') as Date | undefined) ?? new Date()).getTime();
      if (fromMs !== null && createdMs < fromMs) return false;
      if (toMs !== null && createdMs > toMs) return false;

      if (query.followUpFilter === 'pending') {
        if (!doc.followUpAt || doc.followUpCompletedAt) return false;
      } else if (query.followUpFilter === 'overdue') {
        if (!doc.followUpAt || doc.followUpCompletedAt || doc.followUpAt.getTime() > nowMs) {
          return false;
        }
      } else if (query.followUpFilter === 'completed') {
        if (!doc.followUpCompletedAt) return false;
      }

      return true;
    });
  }

  async listEnquiries(query: {
    page: number;
    limit: number;
    status?: string;
    priority?: string;
    source?: string;
    leadStage?: string;
    type?: string;
    country?: string;
    assignedTo?: string;
    followUpFilter?: string;
    dateFrom?: string;
    dateTo?: string;
    search?: string;
    sortOrder?: 'asc' | 'desc';
  }) {
    const filtered = await this.applyEnquiryFilters(query);
    const total = filtered.length;
    const start = (query.page - 1) * query.limit;
    const sliced = filtered.slice(start, start + query.limit);

    return {
      data: sliced.map(mapEnquiryDto),
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
  }

  async exportEnquiries(
    query: Parameters<CrmService['applyEnquiryFilters']>[0],
    format: 'csv' | 'xlsx',
  ): Promise<{ buffer: Buffer; mimeType: string; filename: string }> {
    const rows = await this.applyEnquiryFilters(query);
    const headers = [
      'Reference Code',
      'Type',
      'Source',
      'Status',
      'Priority',
      'Lead Stage',
      'Lead Score',
      'Company Name',
      'Contact Person',
      'Email',
      'Phone',
      'Country',
      'Commodity / Grade',
      'Quantity',
      'Packaging Requirement',
      'Incoterm',
      'Destination Port',
      'Assigned Staff',
      'Follow-Up Date',
      'Created At',
    ];

    const data = rows.map((doc) => {
      const dto = mapEnquiryDto(doc);
      return [
        dto.referenceCode,
        dto.type.toUpperCase(),
        dto.source,
        dto.status,
        dto.priority,
        dto.leadStage,
        dto.leadScore,
        dto.companyName,
        dto.contactName,
        dto.email,
        dto.phone,
        dto.country,
        dto.productInterest,
        dto.quantity ?? '',
        dto.packagingRequirement ?? '',
        dto.preferredIncoterm ?? '',
        dto.destinationPort ?? '',
        dto.assignedTo ? dto.assignedTo.fullName || dto.assignedTo.email : 'Unassigned',
        dto.followUpAt ?? '',
        dto.createdAt,
      ];
    });

    if (format === 'xlsx') {
      return {
        buffer: buildSafeXlsxBuffer('Enquiries', headers, data),
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        filename: 'jd-enterprises-enquiries.xlsx',
      };
    }

    return {
      buffer: buildSafeCsvBuffer(headers, data),
      mimeType: 'text/csv; charset=utf-8',
      filename: 'jd-enterprises-enquiries.csv',
    };
  }

  async getEnquiryTimeline(enquiryId: string): Promise<CrmTimelineEvent[]> {
    const enquiry = await EnquiryModel.findById(enquiryId);
    if (!enquiry) {
      throw new AppError(404, 'ENQUIRY_NOT_FOUND', 'Enquiry not found');
    }

    const events: CrmTimelineEvent[] = (enquiry.activities ?? []).map((act, idx) => ({
      id: `enq-${String(enquiry._id)}-${idx}`,
      eventType: (act.eventType as CrmTimelineEvent['eventType']) ?? 'note_added',
      summary: act.summary,
      actorUserId: act.actorUserId ? String(act.actorUserId) : null,
      actorName: act.actorName,
      actorEmail: act.actorEmail,
      sourceRecordType: 'enquiry',
      sourceRecordId: String(enquiry._id),
      metadata: act.metadata,
      createdAt: act.createdAt ? act.createdAt.toISOString() : new Date().toISOString(),
    }));

    const [quotations, notifications] = await Promise.all([
      QuotationModel.find({ enquiryId: enquiry._id }).select('quoteNumber status createdAt'),
      NotificationModel.find({ eventType: /^crm\.enquiry\./ })
        .select('eventType channel subject recipientEmail deliveryStatus payload createdAt')
        .sort({ createdAt: -1 })
        .limit(100),
    ]);

    for (const q of quotations) {
      events.push({
        id: `qt-${String(q._id)}`,
        eventType: 'quotation_created',
        summary: `Quotation ${q.quoteNumber} created (status: ${q.status})`,
        sourceRecordType: 'quotation',
        sourceRecordId: String(q._id),
        createdAt: ((q.get('createdAt') as Date | undefined) ?? new Date()).toISOString(),
      });
    }

    const eqIdStr = String(enquiry._id);
    for (const n of notifications) {
      const payloadId = (n.payload as { enquiryId?: string } | undefined)?.enquiryId;
      if (payloadId === eqIdStr && n.channel === 'email') {
        events.push({
          id: `notif-${String(n._id)}`,
          eventType: 'email_sent',
          summary: `${n.subject} → ${n.recipientEmail ?? 'recipient'} (${n.deliveryStatus})`,
          sourceRecordType: 'notification',
          sourceRecordId: String(n._id),
          createdAt: ((n.get('createdAt') as Date | undefined) ?? new Date()).toISOString(),
        });
      }
    }

    events.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return events;
  }

  async getEnquiryDetail(enquiryId: string) {
    const doc = await EnquiryModel.findById(enquiryId)
      .populate('assignedTo', 'fullName email')
      .populate('buyerId', 'companyName primaryEmail onboardingStatus')
      .populate('productId', 'name slug')
      .populate('potentialDuplicateBuyerIds', 'companyName primaryEmail country');

    if (!doc) {
      throw new AppError(404, 'ENQUIRY_NOT_FOUND', 'Enquiry not found');
    }

    const timeline = await this.getEnquiryTimeline(enquiryId);
    return {
      ...mapEnquiryDto(doc),
      timeline,
    };
  }

  async updateEnquiry(
    enquiryId: string,
    input: AdminEnquiryUpdateInput,
    actor: CrmActor,
  ) {
    const doc = await EnquiryModel.findById(enquiryId);
    if (!doc) {
      throw new AppError(404, 'ENQUIRY_NOT_FOUND', 'Enquiry not found');
    }

    const config = await this.getCrmConfig();
    if (input.status && input.status !== doc.status) {
      const statusCfg = config.enquiryStatuses.find((s) => s.key === input.status);
      if (statusCfg && !statusCfg.enabled && input.status !== 'archived') {
        throw new AppError(
          400,
          'STATUS_DISABLED',
          `Enquiry status "${statusCfg.label}" is currently disabled in CRM configuration`,
        );
      }
    }

    const previousStatus = doc.status;
    const previousLeadStage = doc.leadStage;

    const editableKeys = [
      'type',
      'source',
      'companyName',
      'contactName',
      'email',
      'phone',
      'country',
      'productInterest',
      'productId',
      'quantity',
      'packagingRequirement',
      'preferredIncoterm',
      'destinationPort',
      'message',
      'status',
      'priority',
      'leadStage',
      'lostReason',
    ] as const;

    for (const k of editableKeys) {
      if (input[k] !== undefined) {
        doc.set(k, input[k]);
      }
    }

    // Recompute lead score cleanly with updated attributes
    const rescored = computeLeadScore(
      {
        companyName: doc.companyName,
        email: doc.email,
        phone: doc.phone,
        type: doc.type,
        source: doc.source,
        quantity: doc.quantity,
        destinationPort: doc.destinationPort,
        preferredIncoterm: doc.preferredIncoterm,
        packagingRequirement: doc.packagingRequirement,
        message: doc.message,
        priority: doc.priority,
      },
      config.scoringCriteria,
    );
    doc.leadScore = rescored.score;
    doc.leadScoreBreakdown = rescored.breakdown;

    if (input.status && input.status !== previousStatus) {
      if (input.status === 'qualified') {
        doc.leadStage = 'qualified';
        doc.qualifiedAt = doc.qualifiedAt ?? new Date();
      } else if (input.status === 'converted') {
        doc.leadStage = 'converted';
        doc.convertedAt = doc.convertedAt ?? new Date();
      } else if (input.status === 'lost') {
        doc.leadStage = 'disqualified';
      } else if (input.status === 'archived') {
        doc.archivedAt = new Date();
      }

      doc.activities.push({
        eventType: 'status_changed',
        summary: `Status updated from ${previousStatus} to ${input.status}${
          input.lostReason ? ` (${input.lostReason})` : ''
        }`,
        actorUserId: (actor.userId ?? null) as unknown as undefined,
        actorEmail: actor.email ?? null,
        actorName: actor.fullName ?? null,
        metadata: { previousStatus, newStatus: input.status },
        createdAt: new Date(),
      });
    }

    if (input.leadStage && input.leadStage !== previousLeadStage) {
      if (input.leadStage === 'qualified') {
        doc.qualifiedAt = doc.qualifiedAt ?? new Date();
      }
      doc.activities.push({
        eventType: 'lead_qualified',
        summary: `Lead stage moved from ${previousLeadStage} to ${input.leadStage} (score: ${doc.leadScore})`,
        actorUserId: (actor.userId ?? null) as unknown as undefined,
        actorEmail: actor.email ?? null,
        actorName: actor.fullName ?? null,
        metadata: { previousLeadStage, leadStage: input.leadStage, leadScore: doc.leadScore },
        createdAt: new Date(),
      });
    }

    await doc.save();

    if (input.status && input.status !== previousStatus) {
      let assigneeEmail: string | null = null;
      if (doc.assignedTo) {
        const staff = await UserModel.findById(doc.assignedTo).select('email');
        assigneeEmail = staff?.email ?? null;
      }
      await this.notifications.notifyStatusChange({
        enquiryId: String(doc._id),
        referenceCode: doc.referenceCode,
        companyName: doc.companyName,
        contactName: doc.contactName,
        buyerEmail: doc.email,
        previousStatus,
        newStatus: input.status,
        assigneeUserId: doc.assignedTo ? String(doc.assignedTo) : null,
        assigneeEmail,
      });
    }

    return this.getEnquiryDetail(enquiryId);
  }

  async assignEnquiry(
    enquiryId: string,
    input: { assignedTo: string | null; note?: string },
    actor: CrmActor,
  ) {
    const doc = await EnquiryModel.findById(enquiryId);
    if (!doc) {
      throw new AppError(404, 'ENQUIRY_NOT_FOUND', 'Enquiry not found');
    }

    if (input.assignedTo === null) {
      doc.assignedTo = null;
      doc.activities.push({
        eventType: 'staff_assigned',
        summary: 'Enquiry unassigned from staff owner',
        actorUserId: (actor.userId ?? null) as unknown as undefined,
        actorEmail: actor.email ?? null,
        actorName: actor.fullName ?? null,
        createdAt: new Date(),
      });
      await doc.save();
      return this.getEnquiryDetail(enquiryId);
    }

    const assignee = await UserModel.findById(input.assignedTo)
      .populate('roleId', 'name')
      .select('email fullName status buyerId roleId');
    if (!assignee || assignee.status !== 'active' || assignee.buyerId) {
      throw new AppError(400, 'INVALID_ASSIGNEE', 'Target staff account is invalid or inactive');
    }

    doc.assignedTo = assignee._id;
    if (doc.status === 'new') {
      doc.status = 'under_review';
    }
    if (!doc.followUpAt) {
      const cfg = await this.getCrmConfig();
      doc.followUpAt = new Date(Date.now() + cfg.autoAssignFollowUpHours * 3600 * 1000);
    }

    doc.activities.push({
      eventType: 'staff_assigned',
      summary: `Assigned to ${assignee.fullName} (${assignee.email})${
        input.note ? ` — ${input.note}` : ''
      }`,
      actorUserId: (actor.userId ?? null) as unknown as undefined,
      actorEmail: actor.email ?? null,
      actorName: actor.fullName ?? null,
      metadata: { assigneeId: String(assignee._id), assigneeEmail: assignee.email },
      createdAt: new Date(),
    });
    await doc.save();

    await this.notifications.notifyEnquiryAssigned({
      enquiryId: String(doc._id),
      referenceCode: doc.referenceCode,
      companyName: doc.companyName,
      productInterest: doc.productInterest,
      assigneeUserId: String(assignee._id),
      assigneeEmail: assignee.email,
      assigneeName: assignee.fullName,
      assignedByEmail: actor.email ?? 'admin',
    });

    return this.getEnquiryDetail(enquiryId);
  }

  async addEnquiryNote(enquiryId: string, note: string, actor: CrmActor) {
    const doc = await EnquiryModel.findById(enquiryId);
    if (!doc) {
      throw new AppError(404, 'ENQUIRY_NOT_FOUND', 'Enquiry not found');
    }

    const authorId = actor.userId as unknown as EnquiryDocument['internalNotes'][number]['authorId'];
    doc.internalNotes.push({
      authorId,
      authorName: actor.fullName ?? actor.email ?? 'Staff',
      note,
      createdAt: new Date(),
    });

    doc.activities.push({
      eventType: 'note_added',
      summary: `Internal note added by ${actor.fullName ?? actor.email ?? 'Staff'}`,
      actorUserId: (actor.userId ?? null) as unknown as undefined,
      actorEmail: actor.email ?? null,
      actorName: actor.fullName ?? null,
      metadata: { notePreview: note.slice(0, 120) },
      createdAt: new Date(),
    });

    await doc.save();
    return this.getEnquiryDetail(enquiryId);
  }

  async scheduleEnquiryFollowUp(
    enquiryId: string,
    input: {
      followUpAt?: string | null;
      followUpNote?: string;
      markCompleted?: boolean;
      sendReminderEmail?: boolean;
    },
    actor: CrmActor,
  ) {
    const doc = await EnquiryModel.findById(enquiryId);
    if (!doc) {
      throw new AppError(404, 'ENQUIRY_NOT_FOUND', 'Enquiry not found');
    }

    if (input.followUpAt !== undefined) {
      doc.followUpAt = input.followUpAt ? new Date(input.followUpAt) : null;
      if (input.followUpAt) {
        doc.followUpCompletedAt = null;
      }
    }
    if (input.followUpNote !== undefined) {
      doc.followUpNote = input.followUpNote;
    }

    if (input.markCompleted) {
      doc.followUpCompletedAt = new Date();
      doc.activities.push({
        eventType: 'follow_up_completed',
        summary: `Follow-up marked completed${input.followUpNote ? `: ${input.followUpNote}` : ''}`,
        actorUserId: (actor.userId ?? null) as unknown as undefined,
        actorEmail: actor.email ?? null,
        actorName: actor.fullName ?? null,
        createdAt: new Date(),
      });
    } else if (doc.followUpAt) {
      doc.activities.push({
        eventType: 'follow_up_scheduled',
        summary: `Follow-up scheduled for ${doc.followUpAt.toISOString()}${
          doc.followUpNote ? ` — ${doc.followUpNote}` : ''
        }`,
        actorUserId: (actor.userId ?? null) as unknown as undefined,
        actorEmail: actor.email ?? null,
        actorName: actor.fullName ?? null,
        createdAt: new Date(),
      });
    }

    if (input.sendReminderEmail && doc.followUpAt) {
      let recipientEmail = actor.email ?? '';
      let recipientUserId: string | null = actor.userId ?? null;
      if (doc.assignedTo) {
        const assignee = await UserModel.findById(doc.assignedTo).select('email');
        if (assignee?.email) {
          recipientEmail = assignee.email;
          recipientUserId = String(assignee._id);
        }
      }
      if (recipientEmail) {
        await this.notifications.notifyFollowUpReminder({
          enquiryId: String(doc._id),
          referenceCode: doc.referenceCode,
          companyName: doc.companyName,
          followUpAt: doc.followUpAt,
          followUpNote: doc.followUpNote,
          recipientUserId,
          recipientEmail,
        });
        doc.followUpReminderSentAt = new Date();
        doc.activities.push({
          eventType: 'reminder_sent',
          summary: `Follow-up reminder sent to ${recipientEmail}`,
          actorUserId: (actor.userId ?? null) as unknown as undefined,
          actorEmail: actor.email ?? null,
          actorName: actor.fullName ?? null,
          createdAt: new Date(),
        });
      }
    }

    await doc.save();
    return this.getEnquiryDetail(enquiryId);
  }

  async attachAdminDocumentToEnquiry(
    enquiryId: string,
    params: {
      storageDriver: 'local' | 'r2';
      storageKey: string;
      originalFilename: string;
      mimeType: string;
      sizeBytes: number;
      buffer: Buffer;
    },
    actor: CrmActor,
  ) {
    const enquiry = await EnquiryModel.findById(enquiryId);
    if (!enquiry) {
      throw new AppError(404, 'ENQUIRY_NOT_FOUND', 'Enquiry not found');
    }

    const checksumSha256 = crypto.createHash('sha256').update(params.buffer).digest('hex');
    const doc = await DocumentModel.create({
      title: `Enquiry Attachment (${enquiry.referenceCode}): ${params.originalFilename}`,
      category: 'other',
      visibility: 'admin_only',
      enquiryId: enquiry._id,
      buyerId: enquiry.buyerId ?? null,
      storageDriver: params.storageDriver,
      storageKey: params.storageKey,
      originalFilename: params.originalFilename,
      mimeType: params.mimeType,
      sizeBytes: params.sizeBytes,
      checksumSha256,
      checklistStatus: 'verified',
      uploadedBy: actor.userId ?? null,
    });

    enquiry.attachments.push({
      documentId: doc._id,
      filename: doc.originalFilename,
      mimeType: doc.mimeType,
      sizeBytes: doc.sizeBytes,
    });
    enquiry.activities.push({
      eventType: 'document_uploaded',
      summary: `Attached file "${doc.originalFilename}"`,
      actorUserId: (actor.userId ?? null) as unknown as undefined,
      actorEmail: actor.email ?? null,
      actorName: actor.fullName ?? null,
      createdAt: new Date(),
    });
    await enquiry.save();

    return this.getEnquiryDetail(enquiryId);
  }

  async archiveOrDeleteEnquiry(enquiryId: string, hardDelete: boolean, actor: CrmActor) {
    const doc = await EnquiryModel.findById(enquiryId);
    if (!doc) {
      throw new AppError(404, 'ENQUIRY_NOT_FOUND', 'Enquiry not found');
    }

    if (hardDelete) {
      if (doc.buyerId) {
        const qtCount = await QuotationModel.countDocuments({ enquiryId: doc._id });
        if (qtCount > 0) {
          throw new AppError(
            409,
            'ENQUIRY_LINKED_TO_QUOTATION',
            'Cannot permanently delete an enquiry linked to quotations; archive it instead.',
          );
        }
      }
      await doc.deleteOne();
      return { deleted: true, id: enquiryId };
    }

    doc.status = 'archived';
    doc.archivedAt = new Date();
    doc.activities.push({
      eventType: 'status_changed',
      summary: 'Enquiry archived',
      actorUserId: (actor.userId ?? null) as unknown as undefined,
      actorEmail: actor.email ?? null,
      actorName: actor.fullName ?? null,
      createdAt: new Date(),
    });
    await doc.save();
    return this.getEnquiryDetail(enquiryId);
  }

  async createBuyer(input: BuyerCreateInput, actor: CrmActor) {
    const exactEmailExisting = await BuyerModel.findOne({
      primaryEmail: input.primaryEmail.toLowerCase(),
    });
    if (exactEmailExisting) {
      throw new AppError(
        409,
        'DUPLICATE_BUYER_EMAIL',
        `A buyer profile with email "${input.primaryEmail}" already exists (${exactEmailExisting.companyName}). Review and open that buyer instead.`,
        [
          {
            field: 'primaryEmail',
            message: `${exactEmailExisting.companyName} (${String(exactEmailExisting._id)})`,
          },
        ],
      );
    }

    const fuzzyMatches = await this.findDuplicateBuyers({
      email: input.primaryEmail,
      companyName: input.companyName,
      country: input.country,
      phone: input.phone,
    });

    if (fuzzyMatches.length > 0 && !input.confirmCreateDespiteMatch) {
      throw new AppError(
        409,
        'POTENTIAL_DUPLICATE_BUYER',
        `Found ${fuzzyMatches.length} potential matching buyer record(s). Review before creating to prevent duplicates.`,
        fuzzyMatches.map((m) => ({
          field: String(m.id),
          message: `${m.companyName} (${m.primaryEmail}) — ${m.matchReasons.join(', ')}`,
        })),
      );
    }

    const created = await BuyerModel.create({
      companyName: input.companyName,
      country: input.country,
      region: input.region,
      city: input.city,
      address: input.address,
      primaryEmail: input.primaryEmail.toLowerCase(),
      phone: input.phone,
      website: input.website,
      businessType: input.businessType,
      classification: input.classification,
      productInterests: input.productInterests ?? [],
      preferredPackaging: input.preferredPackaging ?? [],
      destinationPorts: input.destinationPorts ?? [],
      communicationPreference: input.communicationPreference ?? 'email',
      accountOwnerId: input.accountOwnerId ?? null,
      leadSource: input.leadSource ?? 'manual_admin',
      contacts: input.contacts ?? [],
      preferredIncoterms: input.preferredIncoterms,
      preferredCurrency: input.preferredCurrency ?? 'USD',
      onboardingStatus: input.onboardingStatus ?? 'lead',
      createdBy: actor.userId ?? null,
      activities: [
        {
          eventType: 'buyer_created',
          summary: `Buyer profile created for ${input.companyName} (${input.country})`,
          actorUserId: (actor.userId ?? null) as unknown as undefined,
          actorEmail: actor.email ?? null,
          actorName: actor.fullName ?? null,
          createdAt: new Date(),
        },
      ],
    });

    await created.populate('accountOwnerId', 'fullName email');
    return this.getBuyerDetail(String(created._id));
  }

  async convertLeadToBuyer(
    enquiryId: string,
    input: EnquiryConvertToBuyerInput,
    actor: CrmActor,
  ) {
    const enquiry = await EnquiryModel.findById(enquiryId);
    if (!enquiry) {
      throw new AppError(404, 'ENQUIRY_NOT_FOUND', 'Enquiry not found');
    }

    let targetBuyer: BuyerDocument | null = null;

    if (input.mode === 'link_existing') {
      if (!input.existingBuyerId) {
        throw new AppError(
          400,
          'MISSING_EXISTING_BUYER_ID',
          'existingBuyerId is required when linking to an existing buyer',
        );
      }
      targetBuyer = await BuyerModel.findById(input.existingBuyerId);
      if (!targetBuyer) {
        throw new AppError(404, 'BUYER_NOT_FOUND', 'Selected existing buyer was not found');
      }
    } else {
      const targetCompany = input.companyName ?? enquiry.companyName;
      const targetCountry = input.country ?? enquiry.country;

      const exactEmail = await BuyerModel.findOne({ primaryEmail: enquiry.email.toLowerCase() });
      if (exactEmail) {
        throw new AppError(
          409,
          'POTENTIAL_DUPLICATE_BUYER',
          `Existing buyer "${exactEmail.companyName}" already uses email ${enquiry.email}. Link to the reviewed buyer record instead of duplicating.`,
          [
            {
              field: String(exactEmail._id),
              message: `${exactEmail.companyName} (${exactEmail.primaryEmail}) — Exact email match`,
            },
          ],
        );
      }

      const candidates = await this.findDuplicateBuyers({
        email: enquiry.email,
        companyName: targetCompany,
        country: targetCountry,
        phone: enquiry.phone,
      });

      if (candidates.length > 0 && !input.confirmCreateDespiteMatch) {
        throw new AppError(
          409,
          'POTENTIAL_DUPLICATE_BUYER',
          `Found ${candidates.length} potential duplicate buyer match(es). Review and either link existing buyer or confirm separate creation.`,
          candidates.map((m) => ({
            field: String(m.id),
            message: `${m.companyName} (${m.primaryEmail}) — ${m.matchReasons.join(', ')}`,
          })),
        );
      }

      targetBuyer = await BuyerModel.create({
        companyName: targetCompany,
        country: targetCountry,
        region: input.region,
        city: input.city,
        address: input.address,
        primaryEmail: enquiry.email.toLowerCase(),
        phone: enquiry.phone,
        website: input.website,
        businessType: input.businessType,
        classification: input.classification ?? 'importer',
        productInterests: [enquiry.productInterest],
        preferredPackaging:
          input.preferredPackaging ??
          (enquiry.packagingRequirement ? [enquiry.packagingRequirement] : []),
        destinationPorts:
          input.destinationPorts ??
          (enquiry.destinationPort ? [enquiry.destinationPort] : []),
        communicationPreference: input.communicationPreference ?? 'email',
        accountOwnerId: input.accountOwnerId ?? enquiry.assignedTo ?? null,
        leadSource: enquiry.source,
        convertedFromEnquiryId: enquiry._id,
        contacts: [
          {
            name: enquiry.contactName,
            role: 'Primary Trade Contact',
            email: enquiry.email.toLowerCase(),
            phone: enquiry.phone,
            isPrimary: true,
          },
        ],
        preferredIncoterms: input.preferredIncoterms ?? enquiry.preferredIncoterm,
        preferredCurrency: input.preferredCurrency ?? 'USD',
        onboardingStatus: 'active',
        createdBy: actor.userId ?? null,
        activities: [
          {
            eventType: 'buyer_created',
            summary: `Buyer profile created via lead conversion from ${enquiry.referenceCode}`,
            actorUserId: (actor.userId ?? null) as unknown as undefined,
            actorEmail: actor.email ?? null,
            actorName: actor.fullName ?? null,
            metadata: { enquiryId: String(enquiry._id), referenceCode: enquiry.referenceCode },
            createdAt: new Date(),
          },
        ],
      });
    }

    // Update both Buyer and Enquiry timelines cleanly
    if (input.mode === 'link_existing') {
      if (!targetBuyer.productInterests.includes(enquiry.productInterest)) {
        targetBuyer.productInterests.push(enquiry.productInterest);
      }
      if (
        enquiry.destinationPort &&
        !targetBuyer.destinationPorts.includes(enquiry.destinationPort)
      ) {
        targetBuyer.destinationPorts.push(enquiry.destinationPort);
      }
    }

    targetBuyer.activities.push({
      eventType: 'lead_converted',
      summary: `Linked & converted enquiry ${enquiry.referenceCode} (${enquiry.productInterest})`,
      actorUserId: (actor.userId ?? null) as unknown as undefined,
      actorEmail: actor.email ?? null,
      actorName: actor.fullName ?? null,
      metadata: { enquiryId: String(enquiry._id), referenceCode: enquiry.referenceCode },
      createdAt: new Date(),
    });
    await targetBuyer.save();

    enquiry.buyerId = targetBuyer._id;
    enquiry.status = 'converted';
    enquiry.leadStage = 'converted';
    enquiry.convertedAt = new Date();
    enquiry.activities.push({
      eventType: 'lead_converted',
      summary: `Converted to Buyer profile "${targetBuyer.companyName}"`,
      actorUserId: (actor.userId ?? null) as unknown as undefined,
      actorEmail: actor.email ?? null,
      actorName: actor.fullName ?? null,
      metadata: { buyerId: String(targetBuyer._id), companyName: targetBuyer.companyName },
      createdAt: new Date(),
    });
    await enquiry.save();

    return {
      enquiry: await this.getEnquiryDetail(String(enquiry._id)),
      buyer: await this.getBuyerDetail(String(targetBuyer._id)),
    };
  }

  async listBuyers(query: {
    page: number;
    limit: number;
    search?: string;
    onboardingStatus?: string;
    classification?: string;
    country?: string;
    accountOwnerId?: string;
    includeArchived?: boolean;
    sortOrder?: 'asc' | 'desc';
  }) {
    const filter: Record<string, unknown> = {};
    if (!query.includeArchived) {
      filter.archivedAt = null;
    }
    if (query.onboardingStatus && query.onboardingStatus !== 'all') {
      filter.onboardingStatus = query.onboardingStatus;
    }
    if (query.classification && query.classification !== 'all') {
      filter.classification = query.classification;
    }
    if (query.country && query.country.trim()) {
      filter.country = new RegExp(escapeRegExp(query.country.trim()), 'i');
    }
    if (query.accountOwnerId && query.accountOwnerId !== 'all') {
      filter.accountOwnerId = query.accountOwnerId;
    }
    if (query.search && query.search.trim()) {
      const pattern = new RegExp(escapeRegExp(query.search.trim()), 'i');
      filter.$or = [
        { companyName: pattern },
        { primaryEmail: pattern },
        { country: pattern },
        { city: pattern },
        { productInterests: pattern },
      ];
    }

    const total = await BuyerModel.countDocuments(filter);
    const docs = await BuyerModel.find(filter)
      .populate('accountOwnerId', 'fullName email')
      .sort({ updatedAt: query.sortOrder === 'asc' ? 1 : -1 })
      .skip((query.page - 1) * query.limit)
      .limit(query.limit);

    return {
      data: docs.map(mapBuyerDto),
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
  }

  async exportBuyers(format: 'csv' | 'xlsx') {
    const docs = await BuyerModel.find({ archivedAt: null })
      .populate('accountOwnerId', 'fullName email')
      .sort({ companyName: 1 });

    const headers = [
      'Company Name',
      'Primary Email',
      'Phone',
      'Country',
      'Region',
      'Classification',
      'Status',
      'Product Interests',
      'Preferred Packaging',
      'Destination Ports',
      'Incoterm',
      'Currency',
      'Account Owner',
      'Created At',
    ];

    const data = docs.map((d) => {
      const dto = mapBuyerDto(d);
      return [
        dto.companyName,
        dto.primaryEmail,
        dto.phone ?? '',
        dto.country,
        dto.region ?? '',
        dto.classification ?? '',
        dto.onboardingStatus,
        dto.productInterests.join('; '),
        dto.preferredPackaging.join('; '),
        dto.destinationPorts.join('; '),
        dto.preferredIncoterms ?? '',
        dto.preferredCurrency,
        dto.accountOwner ? dto.accountOwner.fullName || dto.accountOwner.email : '',
        dto.createdAt,
      ];
    });

    if (format === 'xlsx') {
      return {
        buffer: buildSafeXlsxBuffer('Buyers', headers, data),
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        filename: 'jd-enterprises-buyers.xlsx',
      };
    }

    return {
      buffer: buildSafeCsvBuffer(headers, data),
      mimeType: 'text/csv; charset=utf-8',
      filename: 'jd-enterprises-buyers.csv',
    };
  }

  async getBuyerTimeline(buyerId: string): Promise<CrmTimelineEvent[]> {
    const buyer = await BuyerModel.findById(buyerId);
    if (!buyer) {
      throw new AppError(404, 'BUYER_NOT_FOUND', 'Buyer profile not found');
    }

    const events: CrmTimelineEvent[] = (buyer.activities ?? []).map((act, idx) => ({
      id: `buyer-${String(buyer._id)}-${idx}`,
      eventType: (act.eventType as CrmTimelineEvent['eventType']) ?? 'communication_logged',
      summary: act.summary,
      actorUserId: act.actorUserId ? String(act.actorUserId) : null,
      actorName: act.actorName,
      actorEmail: act.actorEmail,
      sourceRecordType: 'buyer',
      sourceRecordId: String(buyer._id),
      metadata: act.metadata,
      createdAt: act.createdAt ? act.createdAt.toISOString() : new Date().toISOString(),
    }));

    const [enquiries, rfqs, quotations, orders, documents] = await Promise.all([
      EnquiryModel.find({ buyerId: buyer._id }).select('referenceCode productInterest activities createdAt'),
      RfqModel.find({ buyerId: buyer._id }).select('rfqNumber status createdAt'),
      QuotationModel.find({ buyerId: buyer._id }).select('quoteNumber status createdAt'),
      OrderModel.find({ buyerId: buyer._id }).select('orderNumber orderStatus createdAt'),
      DocumentModel.find({ buyerId: buyer._id }).select('title originalFilename createdAt'),
    ]);

    for (const r of rfqs) {
      events.push({
        id: `brfq-${String(r._id)}`,
        eventType: 'quotation_created',
        summary: `RFQ ${r.rfqNumber} created (${r.status})`,
        sourceRecordType: 'enquiry',
        sourceRecordId: String(r._id),
        createdAt: ((r.get('createdAt') as Date | undefined) ?? new Date()).toISOString(),
      });
    }

    for (const eq of enquiries) {
      for (let i = 0; i < (eq.activities ?? []).length; i++) {
        const act = eq.activities[i]!;
        events.push({
          id: `eq-${String(eq._id)}-${i}`,
          eventType: (act.eventType as CrmTimelineEvent['eventType']) ?? 'enquiry_received',
          summary: `[${eq.referenceCode}] ${act.summary}`,
          actorUserId: act.actorUserId ? String(act.actorUserId) : null,
          actorName: act.actorName,
          actorEmail: act.actorEmail,
          sourceRecordType: 'enquiry',
          sourceRecordId: String(eq._id),
          createdAt: act.createdAt ? act.createdAt.toISOString() : new Date().toISOString(),
        });
      }
    }

    for (const q of quotations) {
      events.push({
        id: `bqt-${String(q._id)}`,
        eventType: 'quotation_created',
        summary: `Quotation ${q.quoteNumber} created (${q.status})`,
        sourceRecordType: 'quotation',
        sourceRecordId: String(q._id),
        createdAt: ((q.get('createdAt') as Date | undefined) ?? new Date()).toISOString(),
      });
    }

    for (const o of orders) {
      events.push({
        id: `bord-${String(o._id)}`,
        eventType: 'order_created',
        summary: `Order ${o.orderNumber} created (${o.orderStatus})`,
        sourceRecordType: 'order',
        sourceRecordId: String(o._id),
        createdAt: ((o.get('createdAt') as Date | undefined) ?? new Date()).toISOString(),
      });
    }

    for (const d of documents) {
      events.push({
        id: `bdoc-${String(d._id)}`,
        eventType: 'document_uploaded',
        summary: `Document attached: ${d.title} (${d.originalFilename})`,
        sourceRecordType: 'document',
        sourceRecordId: String(d._id),
        createdAt: ((d.get('createdAt') as Date | undefined) ?? new Date()).toISOString(),
      });
    }

    events.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return events;
  }

  async getBuyerDetail(buyerId: string) {
    const doc = await BuyerModel.findById(buyerId).populate('accountOwnerId', 'fullName email');
    if (!doc) {
      throw new AppError(404, 'BUYER_NOT_FOUND', 'Buyer profile not found');
    }

    const [enquiries, quotations, orders, documents, timeline] = await Promise.all([
      EnquiryModel.find({ buyerId: doc._id })
        .sort({ createdAt: -1 })
        .select('referenceCode type source status priority leadScore productInterest quantity createdAt'),
      QuotationModel.find({ buyerId: doc._id })
        .sort({ createdAt: -1 })
        .select('quoteNumber status subtotal currency validUntil createdAt'),
      OrderModel.find({ buyerId: doc._id })
        .sort({ createdAt: -1 })
        .select('orderNumber orderStatus paymentStatus totalAmount currency createdAt'),
      DocumentModel.find({ buyerId: doc._id })
        .sort({ createdAt: -1 })
        .select('title category visibility originalFilename mimeType sizeBytes checklistStatus createdAt'),
      this.getBuyerTimeline(buyerId),
    ]);

    return {
      ...mapBuyerDto(doc),
      enquiries: enquiries.map((e) => ({
        id: String(e._id),
        referenceCode: e.referenceCode,
        type: e.type,
        source: e.source,
        status: e.status,
        priority: e.priority,
        leadScore: e.leadScore,
        productInterest: e.productInterest,
        quantity: e.quantity,
        createdAt: ((e.get('createdAt') as Date | undefined) ?? new Date()).toISOString(),
      })),
      quotations: quotations.map((q) => ({
        id: String(q._id),
        quoteNumber: q.quoteNumber,
        status: q.status,
        subtotal: q.subtotal,
        currency: q.currency,
        validUntil: q.validUntil.toISOString(),
        createdAt: ((q.get('createdAt') as Date | undefined) ?? new Date()).toISOString(),
      })),
      orders: orders.map((o) => ({
        id: String(o._id),
        orderNumber: o.orderNumber,
        orderStatus: o.orderStatus,
        paymentStatus: o.paymentStatus,
        totalAmount: o.totalAmount,
        currency: o.currency,
        createdAt: ((o.get('createdAt') as Date | undefined) ?? new Date()).toISOString(),
      })),
      documents: documents.map((d) => ({
        id: String(d._id),
        title: d.title,
        category: d.category,
        visibility: d.visibility,
        originalFilename: d.originalFilename,
        mimeType: d.mimeType,
        sizeBytes: d.sizeBytes,
        checklistStatus: d.checklistStatus,
        createdAt: ((d.get('createdAt') as Date | undefined) ?? new Date()).toISOString(),
      })),
      timeline,
    };
  }

  async updateBuyer(buyerId: string, input: BuyerUpdateInput, actor: CrmActor) {
    const buyer = await BuyerModel.findById(buyerId);
    if (!buyer) {
      throw new AppError(404, 'BUYER_NOT_FOUND', 'Buyer profile not found');
    }

    if (input.primaryEmail && input.primaryEmail.toLowerCase() !== buyer.primaryEmail) {
      const conflict = await BuyerModel.findOne({ primaryEmail: input.primaryEmail.toLowerCase() });
      if (conflict && String(conflict._id) !== buyerId) {
        throw new AppError(409, 'DUPLICATE_BUYER_EMAIL', 'Another buyer uses this email address');
      }
    }

    const keys = [
      'companyName',
      'country',
      'region',
      'city',
      'address',
      'primaryEmail',
      'phone',
      'website',
      'businessType',
      'classification',
      'productInterests',
      'preferredPackaging',
      'destinationPorts',
      'communicationPreference',
      'accountOwnerId',
      'contacts',
      'preferredIncoterms',
      'preferredCurrency',
      'onboardingStatus',
      'leadSource',
    ] as const;

    for (const k of keys) {
      if (input[k] !== undefined) {
        buyer.set(k, input[k]);
      }
    }

    buyer.activities.push({
      eventType: 'buyer_created',
      summary: `Buyer profile updated by ${actor.fullName ?? actor.email ?? 'Staff'}`,
      actorUserId: (actor.userId ?? null) as unknown as undefined,
      actorEmail: actor.email ?? null,
      actorName: actor.fullName ?? null,
      metadata: { updatedFields: Object.keys(input) },
      createdAt: new Date(),
    });
    await buyer.save();
    return this.getBuyerDetail(buyerId);
  }

  async addBuyerNote(buyerId: string, note: string, actor: CrmActor) {
    const buyer = await BuyerModel.findById(buyerId);
    if (!buyer) {
      throw new AppError(404, 'BUYER_NOT_FOUND', 'Buyer profile not found');
    }

    buyer.notes.push({
      authorId: actor.userId as unknown as BuyerDocument['notes'][number]['authorId'],
      authorName: actor.fullName ?? actor.email ?? 'Staff',
      note,
      createdAt: new Date(),
    });
    buyer.activities.push({
      eventType: 'note_added',
      summary: `Internal note added by ${actor.fullName ?? actor.email ?? 'Staff'}`,
      actorUserId: (actor.userId ?? null) as unknown as undefined,
      actorEmail: actor.email ?? null,
      actorName: actor.fullName ?? null,
      metadata: { notePreview: note.slice(0, 120) },
      createdAt: new Date(),
    });
    await buyer.save();
    return this.getBuyerDetail(buyerId);
  }

  async logBuyerCommunication(
    buyerId: string,
    input: { channel: 'email' | 'phone' | 'whatsapp' | 'meeting' | 'portal'; summary: string },
    actor: CrmActor,
  ) {
    const buyer = await BuyerModel.findById(buyerId);
    if (!buyer) {
      throw new AppError(404, 'BUYER_NOT_FOUND', 'Buyer profile not found');
    }

    buyer.communicationLogs.push({
      authorId: actor.userId as unknown as BuyerDocument['communicationLogs'][number]['authorId'],
      authorName: actor.fullName ?? actor.email ?? 'Staff',
      channel: input.channel,
      summary: input.summary,
      createdAt: new Date(),
    });
    buyer.activities.push({
      eventType: 'communication_logged',
      summary: `[${input.channel.toUpperCase()}] ${input.summary}`,
      channel: input.channel,
      actorUserId: (actor.userId ?? null) as unknown as undefined,
      actorEmail: actor.email ?? null,
      actorName: actor.fullName ?? null,
      createdAt: new Date(),
    });
    await buyer.save();
    return this.getBuyerDetail(buyerId);
  }

  async attachBuyerDocument(
    buyerId: string,
    params: {
      title: string;
      category: 'compliance' | 'commercial_invoice' | 'packing_list' | 'other';
      visibility: 'admin_only' | 'buyer_authorized';
      storageDriver: 'local' | 'r2';
      storageKey: string;
      originalFilename: string;
      mimeType: string;
      sizeBytes: number;
      buffer: Buffer;
    },
    actor: CrmActor,
  ) {
    const buyer = await BuyerModel.findById(buyerId);
    if (!buyer) {
      throw new AppError(404, 'BUYER_NOT_FOUND', 'Buyer profile not found');
    }

    const checksumSha256 = crypto.createHash('sha256').update(params.buffer).digest('hex');
    const doc = await DocumentModel.create({
      title: params.title || params.originalFilename,
      category: params.category,
      visibility: params.visibility,
      buyerId: buyer._id,
      storageDriver: params.storageDriver,
      storageKey: params.storageKey,
      originalFilename: params.originalFilename,
      mimeType: params.mimeType,
      sizeBytes: params.sizeBytes,
      checksumSha256,
      checklistStatus: 'verified',
      uploadedBy: actor.userId ?? null,
    });

    buyer.activities.push({
      eventType: 'document_uploaded',
      summary: `Uploaded buyer document "${doc.title}"`,
      actorUserId: (actor.userId ?? null) as unknown as undefined,
      actorEmail: actor.email ?? null,
      actorName: actor.fullName ?? null,
      metadata: { documentId: String(doc._id), visibility: doc.visibility },
      createdAt: new Date(),
    });
    await buyer.save();
    return this.getBuyerDetail(buyerId);
  }

  async archiveOrDeleteBuyer(buyerId: string, hardDelete: boolean, actor: CrmActor) {
    const buyer = await BuyerModel.findById(buyerId);
    if (!buyer) {
      throw new AppError(404, 'BUYER_NOT_FOUND', 'Buyer profile not found');
    }

    if (hardDelete) {
      const [enqCount, qtCount, ordCount] = await Promise.all([
        EnquiryModel.countDocuments({ buyerId: buyer._id }),
        QuotationModel.countDocuments({ buyerId: buyer._id }),
        OrderModel.countDocuments({ buyerId: buyer._id }),
      ]);
      if (enqCount + qtCount + ordCount > 0) {
        throw new AppError(
          409,
          'BUYER_HAS_HISTORY',
          'Cannot permanently delete buyer with linked enquiries, quotations, or orders; archive instead.',
        );
      }
      await buyer.deleteOne();
      return { deleted: true, id: buyerId };
    }

    buyer.archivedAt = new Date();
    buyer.onboardingStatus = 'suspended';
    buyer.activities.push({
      eventType: 'status_changed',
      summary: `Buyer archived by ${actor.fullName ?? actor.email ?? 'Staff'}`,
      actorUserId: (actor.userId ?? null) as unknown as undefined,
      actorEmail: actor.email ?? null,
      actorName: actor.fullName ?? null,
      createdAt: new Date(),
    });
    await buyer.save();
    return this.getBuyerDetail(buyerId);
  }

  async getDashboardKpis(options?: { dateFrom?: string; dateTo?: string }): Promise<CrmDashboardKpis> {
    const [config, allEnquiries, totalBuyers, activeBuyers] = await Promise.all([
      this.getCrmConfig(),
      EnquiryModel.find({}).select(
        'status source priority leadStage leadScore country followUpAt followUpCompletedAt createdAt',
      ),
      BuyerModel.countDocuments({ archivedAt: null }),
      BuyerModel.countDocuments({ archivedAt: null, onboardingStatus: 'active' }),
    ]);

    const fromMs = options?.dateFrom ? new Date(options.dateFrom).getTime() : null;
    const toMs = options?.dateTo ? new Date(options.dateTo).getTime() : null;
    const nowMs = Date.now();

    const scoped = allEnquiries.filter((e) => {
      if (e.status === 'archived') return false;
      const ms = ((e.get('createdAt') as Date | undefined) ?? new Date()).getTime();
      if (fromMs !== null && ms < fromMs) return false;
      if (toMs !== null && ms > toMs) return false;
      return true;
    });

    const totalEnquiries = scoped.length;
    const newEnquiries = scoped.filter((e) => e.status === 'new').length;
    const qualifiedLeads = scoped.filter(
      (e) => e.leadStage === 'qualified' || e.status === 'qualified',
    ).length;
    const pendingFollowUps = scoped.filter(
      (e) => Boolean(e.followUpAt) && !e.followUpCompletedAt,
    ).length;
    const overdueFollowUps = scoped.filter(
      (e) => Boolean(e.followUpAt) && !e.followUpCompletedAt && e.followUpAt!.getTime() < nowMs,
    ).length;
    const convertedEnquiries = scoped.filter((e) => e.status === 'converted').length;
    const lostEnquiries = scoped.filter((e) => e.status === 'lost').length;
    const conversionRatePercent =
      totalEnquiries > 0 ? Math.round((convertedEnquiries / totalEnquiries) * 1000) / 10 : 0;
    const averageLeadScore =
      totalEnquiries > 0
        ? Math.round(scoped.reduce((sum, e) => sum + (e.leadScore ?? 0), 0) / totalEnquiries)
        : 0;

    const statusCounts = new Map<EnquiryStatus, number>();
    const sourceCounts = new Map<EnquirySource, number>();
    const priorityCounts = new Map<EnquiryPriority, number>();
    const leadStageCounts = new Map<LeadStage, number>();
    const countryCounts = new Map<string, number>();
    const monthlyMap = new Map<string, { enquiries: number; converted: number }>();

    for (const e of scoped) {
      statusCounts.set(e.status, (statusCounts.get(e.status) ?? 0) + 1);
      sourceCounts.set(e.source, (sourceCounts.get(e.source) ?? 0) + 1);
      priorityCounts.set(e.priority, (priorityCounts.get(e.priority) ?? 0) + 1);
      leadStageCounts.set(e.leadStage, (leadStageCounts.get(e.leadStage) ?? 0) + 1);
      const countryKey = e.country || 'Unspecified';
      countryCounts.set(countryKey, (countryCounts.get(countryKey) ?? 0) + 1);

      const createdAt = (e.get('createdAt') as Date | undefined) ?? new Date();
      const monthKey = `${createdAt.getUTCFullYear()}-${String(createdAt.getUTCMonth() + 1).padStart(2, '0')}`;
      const existingMonth = monthlyMap.get(monthKey) ?? { enquiries: 0, converted: 0 };
      existingMonth.enquiries += 1;
      if (e.status === 'converted') existingMonth.converted += 1;
      monthlyMap.set(monthKey, existingMonth);
    }

    const byStatus = config.enquiryStatuses
      .filter((s) => s.enabled || (statusCounts.get(s.key) ?? 0) > 0)
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((s) => ({
        status: s.key,
        label: s.label,
        count: statusCounts.get(s.key) ?? 0,
      }));

    return {
      totalEnquiries,
      newEnquiries,
      qualifiedLeads,
      activeBuyers,
      totalBuyers,
      pendingFollowUps,
      overdueFollowUps,
      convertedEnquiries,
      lostEnquiries,
      conversionRatePercent,
      averageLeadScore,
      byStatus,
      bySource: Array.from(sourceCounts.entries()).map(([source, count]) => ({ source, count })),
      byPriority: Array.from(priorityCounts.entries()).map(([priority, count]) => ({
        priority,
        count,
      })),
      byLeadStage: Array.from(leadStageCounts.entries()).map(([stage, count]) => ({ stage, count })),
      byCountry: Array.from(countryCounts.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10)
        .map(([country, count]) => ({ country, count })),
      monthlyTrend: Array.from(monthlyMap.entries())
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(([month, v]) => ({ month, enquiries: v.enquiries, converted: v.converted })),
    };
  }

  async getLeadReports() {
    const enquiries = await EnquiryModel.find({})
      .populate('assignedTo', 'fullName email')
      .select('source country leadStage leadScore status assignedTo');

    const active = enquiries.filter((e) => e.status !== 'archived');
    const bySourceMap = new Map<
      string,
      { source: string; total: number; qualified: number; converted: number; totalScore: number }
    >();
    const byStaffMap = new Map<
      string,
      { staffName: string; assignedCount: number; qualifiedCount: number; convertedCount: number }
    >();

    for (const e of active) {
      const sEntry = bySourceMap.get(e.source) ?? {
        source: e.source,
        total: 0,
        qualified: 0,
        converted: 0,
        totalScore: 0,
      };
      sEntry.total += 1;
      if (e.leadStage === 'qualified' || e.leadStage === 'converted') sEntry.qualified += 1;
      if (e.status === 'converted') sEntry.converted += 1;
      sEntry.totalScore += e.leadScore ?? 0;
      bySourceMap.set(e.source, sEntry);

      const assignee = e.assignedTo as unknown as {
        _id?: unknown;
        fullName?: string;
        email?: string;
      } | null;
      const staffKey = assignee?._id ? String(assignee._id) : 'unassigned';
      const staffName = assignee?.fullName || assignee?.email || 'Unassigned';
      const stEntry = byStaffMap.get(staffKey) ?? {
        staffName,
        assignedCount: 0,
        qualifiedCount: 0,
        convertedCount: 0,
      };
      stEntry.assignedCount += 1;
      if (e.leadStage === 'qualified' || e.leadStage === 'converted') stEntry.qualifiedCount += 1;
      if (e.status === 'converted') stEntry.convertedCount += 1;
      byStaffMap.set(staffKey, stEntry);
    }

    return {
      sourcePerformance: Array.from(bySourceMap.values()).map((r) => ({
        ...r,
        avgScore: r.total > 0 ? Math.round(r.totalScore / r.total) : 0,
        conversionRatePercent: r.total > 0 ? Math.round((r.converted / r.total) * 1000) / 10 : 0,
      })),
      staffPerformance: Array.from(byStaffMap.values()),
    };
  }

  async listStaffForAssignment() {
    const users = await UserModel.find({ buyerId: null, status: 'active' })
      .populate('roleId', 'name displayName')
      .select('fullName email roleId')
      .sort({ fullName: 1 });
    const staffList = users.map((u) => {
      const r = u.roleId as unknown as { name?: string; displayName?: string } | null;
      return {
        id: String(u._id),
        fullName: u.fullName,
        email: u.email,
        roleName: r?.name ?? '',
        roleDisplayName: r?.displayName ?? '',
      };
    });
    return staffList;
  }

  async provisionBuyerPortalAccount(
    buyerId: string,
    input: { email: string; fullName: string; password: string },
    actor: CrmActor,
  ) {
    const buyer = await BuyerModel.findById(buyerId);
    if (!buyer || buyer.archivedAt) {
      throw new AppError(404, 'BUYER_NOT_FOUND', 'Buyer profile not found');
    }
    const buyerRole = await RoleModel.findOne({ name: 'buyer' });
    if (!buyerRole) {
      throw new AppError(500, 'ROLE_MISSING', 'Buyer role missing in database');
    }
    const emailLower = input.email.trim().toLowerCase();
    const existing = await UserModel.findOne({ email: emailLower });
    if (existing) {
      throw new AppError(409, 'USER_EMAIL_EXISTS', `Account already exists for ${emailLower}`);
    }

    const passwordHash = await hashPassword(input.password);
    const createdUser = await UserModel.create({
      email: emailLower,
      fullName: input.fullName.trim(),
      passwordHash,
      roleId: buyerRole._id,
      buyerId: buyer._id,
      status: 'active',
      mfaEnabled: false,
    });

    if (buyer.onboardingStatus !== 'active') {
      buyer.onboardingStatus = 'active';
    }
    buyer.activities.push({
      eventType: 'buyer_created',
      summary: `Buyer Portal account activated for ${createdUser.email}`,
      actorUserId: (actor.userId ?? null) as unknown as undefined,
      actorEmail: actor.email ?? null,
      actorName: actor.fullName ?? actor.email ?? 'Admin',
      createdAt: new Date(),
    });
    await buyer.save();

    return {
      userId: String(createdUser._id),
      email: createdUser.email,
      fullName: createdUser.fullName,
      buyerId: String(buyer._id),
    };
  }
}
