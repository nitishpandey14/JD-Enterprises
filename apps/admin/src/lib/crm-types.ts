import type {
  BuyerClassification,
  CrmTimelineEvent,
  CurrencyCode,
  EnquiryPriority,
  EnquirySource,
  EnquiryStatus,
  IncotermCode,
  LeadStage,
} from '@jd/shared';

export interface CrmStaffMemberDto {
  id: string;
  fullName: string;
  email: string;
  roleName: string;
  roleDisplayName: string;
}

export interface EnquiryAttachmentDto {
  documentId: string | null;
  filename: string;
  mimeType: string;
  sizeBytes: number;
}

export interface CrmNoteDto {
  authorId: string;
  authorName: string;
  note: string;
  createdAt: string;
}

export interface CrmCommunicationLogDto {
  authorId: string;
  authorName: string;
  channel: 'email' | 'phone' | 'whatsapp' | 'meeting' | 'portal';
  summary: string;
  createdAt: string;
}

export interface AdminEnquiryDto {
  id: string;
  referenceCode: string;
  type: 'general' | 'rfq';
  source: EnquirySource;
  priority: EnquiryPriority;
  companyName: string;
  contactName: string;
  email: string;
  phone: string;
  country: string;
  productInterest: string;
  product: { id: string; name: string; slug: string } | null;
  quantity?: string;
  packagingRequirement?: string;
  preferredIncoterm?: IncotermCode;
  destinationPort?: string;
  message: string;
  attachments: EnquiryAttachmentDto[];
  status: EnquiryStatus;
  leadStage: LeadStage;
  leadScore: number;
  leadScoreBreakdown: Array<{ key: string; label: string; points: number }>;
  assignedTo: { id: string; fullName: string; email: string } | null;
  buyer: {
    id: string;
    companyName: string;
    primaryEmail: string;
    onboardingStatus: string;
  } | null;
  potentialDuplicateBuyers: Array<{
    id: string;
    companyName: string;
    primaryEmail: string;
    country: string;
  }>;
  followUpAt: string | null;
  followUpNote?: string;
  followUpCompletedAt: string | null;
  followUpReminderSentAt: string | null;
  qualifiedAt: string | null;
  convertedAt: string | null;
  lostReason?: string;
  archivedAt: string | null;
  internalNotes: CrmNoteDto[];
  activitiesCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface AdminEnquiryDetailDto extends AdminEnquiryDto {
  timeline: CrmTimelineEvent[];
}

export interface BuyerContactDto {
  name: string;
  role?: string;
  email: string;
  phone?: string;
  isPrimary: boolean;
}

export interface AdminBuyerDto {
  id: string;
  companyName: string;
  country: string;
  region?: string;
  city?: string;
  address?: string;
  primaryEmail: string;
  phone?: string;
  website?: string;
  businessType?: string;
  classification?: BuyerClassification;
  productInterests: string[];
  preferredPackaging: string[];
  destinationPorts: string[];
  communicationPreference: 'email' | 'phone' | 'whatsapp';
  accountOwner: { id: string; fullName: string; email: string } | null;
  leadSource?: string;
  convertedFromEnquiryId: string | null;
  contacts: BuyerContactDto[];
  preferredIncoterms?: IncotermCode;
  preferredCurrency: CurrencyCode;
  onboardingStatus: 'lead' | 'invited' | 'active' | 'suspended';
  notes: CrmNoteDto[];
  communicationLogs: CrmCommunicationLogDto[];
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminBuyerDetailDto extends AdminBuyerDto {
  enquiries: Array<{
    id: string;
    referenceCode: string;
    type: string;
    source: string;
    status: string;
    priority: string;
    leadScore: number;
    productInterest: string;
    quantity?: string;
    createdAt: string;
  }>;
  quotations: Array<{
    id: string;
    quoteNumber: string;
    status: string;
    subtotal: number;
    currency: string;
    validUntil: string;
    createdAt: string;
  }>;
  orders: Array<{
    id: string;
    orderNumber: string;
    orderStatus: string;
    paymentStatus: string;
    totalAmount: number;
    currency: string;
    createdAt: string;
  }>;
  documents: Array<{
    id: string;
    title: string;
    category: string;
    visibility: string;
    originalFilename: string;
    mimeType: string;
    sizeBytes: number;
    checklistStatus: string;
    createdAt: string;
  }>;
  timeline: CrmTimelineEvent[];
}

export interface CrmLeadReportDto {
  sourcePerformance: Array<{
    source: string;
    total: number;
    qualified: number;
    converted: number;
    totalScore: number;
    avgScore: number;
    conversionRatePercent: number;
  }>;
  staffPerformance: Array<{
    staffName: string;
    assignedCount: number;
    qualifiedCount: number;
    convertedCount: number;
  }>;
}

export const ENQUIRY_STATUS_LABELS: Record<EnquiryStatus, string> = {
  new: 'New',
  under_review: 'Under Review',
  qualified: 'Qualified',
  quotation_pending: 'Quotation Pending',
  quotation_sent: 'Quotation Sent',
  negotiation: 'Negotiation',
  converted: 'Converted',
  lost: 'Lost',
  archived: 'Archived',
};

export const ENQUIRY_STATUS_TONES: Record<
  EnquiryStatus,
  'neutral' | 'blue' | 'gold' | 'success' | 'warning' | 'danger'
> = {
  new: 'blue',
  under_review: 'warning',
  qualified: 'gold',
  quotation_pending: 'warning',
  quotation_sent: 'blue',
  negotiation: 'gold',
  converted: 'success',
  lost: 'danger',
  archived: 'neutral',
};

export const PRIORITY_TONES: Record<
  EnquiryPriority,
  'neutral' | 'blue' | 'warning' | 'danger'
> = {
  low: 'neutral',
  medium: 'blue',
  high: 'warning',
  urgent: 'danger',
};

export const SOURCE_LABELS: Record<EnquirySource, string> = {
  website_rfq: 'Website RFQ',
  website_contact: 'Website Contact',
  website_product: 'Product Detail Page',
  manual_admin: 'Admin Desk Entry',
  email: 'Direct Email',
  referral: 'Trade Referral',
  trade_show: 'Trade Show / Exhibition',
};

export const LEAD_STAGE_LABELS: Record<LeadStage, string> = {
  new: 'New Lead',
  contacted: 'Contacted / Reviewing',
  qualified: 'Qualified',
  converted: 'Converted',
  disqualified: 'Disqualified',
};

export const CLASSIFICATION_LABELS: Record<BuyerClassification, string> = {
  importer: 'Importer',
  wholesaler: 'Wholesaler',
  distributor: 'Distributor',
  retailer: 'Retailer',
  processor: 'Processor / Mill',
  broker: 'Broker / Agent',
  institutional: 'Institutional Buyer',
};

export const ONBOARDING_TONES: Record<
  'lead' | 'invited' | 'active' | 'suspended',
  'neutral' | 'blue' | 'success' | 'danger'
> = {
  lead: 'blue',
  invited: 'neutral',
  active: 'success',
  suspended: 'danger',
};

export function formatDateTime(value?: string | null): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

export function formatDateShort(value?: string | null): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function toDatetimeLocalValue(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export async function downloadAdminCrmFile(
  path: string,
  fallbackFilename: string,
): Promise<void> {
  const baseUrl = (
    process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1'
  ).replace(/\/+$/, '');
  const response = await fetch(`${baseUrl}${path}`, {
    method: 'GET',
    credentials: 'include',
  });

  if (!response.ok) {
    let message = `Download failed with status ${response.status}`;
    try {
      const json = (await response.json()) as { error?: { message?: string } };
      if (json?.error?.message) {
        message = json.error.message;
      }
    } catch {
      // keep HTTP message
    }
    throw new Error(message);
  }

  const blob = await response.blob();
  const disposition = response.headers.get('content-disposition') ?? '';
  const match = /filename="?([^";]+)"?/i.exec(disposition);
  const filename = match?.[1] || fallbackFilename;

  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}
