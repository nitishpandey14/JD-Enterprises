import type {
  CurrencyCode,
  IncotermCode,
  QuotationStatus,
  RfqStatus,
} from '../constants/domain.js';

export interface RfqLineItemDto {
  productId: string | null;
  productName: string;
  grade: string;
  specifications?: string;
  quantity: number;
  unit: string;
  packagingRequirement?: string;
}

export interface RfqAttachmentDto {
  documentId: string | null;
  filename: string;
  mimeType: string;
  sizeBytes: number;
}

export interface RfqCommentDto {
  id?: string;
  authorId: string;
  authorName: string;
  comment: string;
  isBuyerVisible: boolean;
  createdAt: string;
}

export interface RfqStatusHistoryDto {
  status: RfqStatus;
  changedByUserId?: string | null;
  changedByName?: string | null;
  note?: string;
  createdAt: string;
}

export interface RfqActivityEventDto {
  id: string;
  eventType: string;
  summary: string;
  actorUserId?: string | null;
  actorName?: string | null;
  actorEmail?: string | null;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

export interface RfqDto {
  id: string;
  rfqNumber: string;
  buyer: {
    id: string;
    companyName: string;
    primaryEmail: string;
    country: string;
  };
  enquiry: {
    id: string;
    referenceCode: string;
  } | null;
  source: 'buyer_portal' | 'admin_panel' | 'converted_enquiry';
  items: RfqLineItemDto[];
  destinationCountry: string;
  destinationPort: string;
  preferredDeliveryDate: string | null;
  incoterm: IncotermCode;
  paymentPreferences?: string;
  buyerNotes?: string;
  attachments: RfqAttachmentDto[];
  status: RfqStatus;
  assignedTo: { id: string; fullName: string; email: string } | null;
  quotation: {
    id: string;
    quoteNumber: string;
    status: QuotationStatus;
    revisionNumber: number;
  } | null;
  comments: RfqCommentDto[];
  statusHistory: RfqStatusHistoryDto[];
  activities: RfqActivityEventDto[];
  createdAt: string;
  updatedAt: string;
}

export interface QuotationChargeLineDto {
  label: string;
  amount: number;
}

export interface QuotationLineItemDto {
  productId: string | null;
  productName: string;
  grade: string;
  specifications?: string;
  packaging: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  lineTotal: number;
}

export interface QuotationRevisionSnapshotDto {
  revisionNumber: number;
  revisionNote?: string;
  items: QuotationLineItemDto[];
  subtotal: number;
  packagingCharges: number;
  freightCharges: number;
  insuranceCharges: number;
  otherCharges: QuotationChargeLineDto[];
  chargesTotal: number;
  totalAmount: number;
  currency: CurrencyCode;
  incoterm: IncotermCode;
  portOfLoading: string;
  destinationPort: string;
  paymentTerms: string;
  validUntil: string;
  notes?: string;
  termsAndConditions?: string;
  pdfDocumentId?: string | null;
  statusAtSnapshot: QuotationStatus;
  sentAt?: string | null;
  revisedBy: string;
  revisedByName: string;
  revisedAt: string;
}

export interface QuotationBuyerResponseEntryDto {
  action: 'accepted' | 'rejected' | 'clarification_requested';
  note?: string;
  respondedByUserId: string;
  respondedByName: string;
  respondedByEmail: string;
  revisionNumber: number;
  respondedAt: string;
}

export interface QuotationDto {
  id: string;
  quoteNumber: string;
  buyer: {
    id: string;
    companyName: string;
    primaryEmail: string;
    country: string;
    phone?: string;
    address?: string;
    city?: string;
  };
  enquiry: { id: string; referenceCode: string } | null;
  rfq: { id: string; rfqNumber: string; status: RfqStatus } | null;
  revisionNumber: number;
  revisions: QuotationRevisionSnapshotDto[];
  items: QuotationLineItemDto[];
  currency: CurrencyCode;
  subtotal: number;
  packagingCharges: number;
  freightCharges: number;
  insuranceCharges: number;
  otherCharges: QuotationChargeLineDto[];
  chargesTotal: number;
  totalAmount: number;
  incoterm: IncotermCode;
  portOfLoading: string;
  destinationPort: string;
  paymentTerms: string;
  validUntil: string;
  notes?: string;
  termsAndConditions?: string;
  internalNotes?: string;
  status: QuotationStatus;
  pdfDocumentId: string | null;
  sentAt: string | null;
  respondedAt: string | null;
  respondedByUserId?: string | null;
  respondedByName?: string | null;
  respondedByEmail?: string | null;
  responseAction?: 'accepted' | 'rejected' | 'clarification_requested' | null;
  responseNote?: string | null;
  buyerResponses: QuotationBuyerResponseEntryDto[];
  expiryReminderSentAt: string | null;
  activities: RfqActivityEventDto[];
  createdAt: string;
  updatedAt: string;
}

export interface QuotationRevisionComparisonDto {
  fromRevisionNumber: number;
  toRevisionNumber: number;
  changes: Array<{
    field: string;
    label: string;
    before: string;
    after: string;
  }>;
  itemChanges: Array<{
    productName: string;
    grade: string;
    changeType: 'added' | 'removed' | 'modified' | 'unchanged';
    beforeSummary?: string;
    afterSummary?: string;
  }>;
}

export interface RfqQuotationDashboardKpis {
  totalRfqs: number;
  newRfqs: number;
  rfqsUnderReview: number;
  quotationsInProgress: number;
  quotationsSent: number;
  acceptedQuotations: number;
  rejectedQuotations: number;
  expiringQuotations: number;
  totalQuotations: number;
  quotationConversionRatePercent: number;
  byStatus: Array<{ status: QuotationStatus; count: number }>;
  byCurrency: Array<{ currency: CurrencyCode; count: number; totalValue: number }>;
  byCountry: Array<{ country: string; count: number }>;
}
