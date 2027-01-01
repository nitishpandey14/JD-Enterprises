import type {
  BuyerClassification,
  EnquiryPriority,
  EnquirySource,
  EnquiryStatus,
  IncotermCode,
  LeadStage,
} from '../constants/domain.js';

export interface CrmEnquiryStatusConfigItem {
  key: EnquiryStatus;
  label: string;
  enabled: boolean;
  sortOrder: number;
  tone: 'neutral' | 'blue' | 'gold' | 'success' | 'warning' | 'danger';
}

export interface CrmLeadScoringCriteria {
  hasCompanyAndWorkEmail: number;
  hasPhoneNumber: number;
  isRfqOrProductEnquiry: number;
  hasQuantitySpecified: number;
  hasDestinationPortOrIncoterm: number;
  hasPackagingDetails: number;
  hasDetailedMessage: number;
  highPriorityOrUrgentBonus: number;
  qualifiedThreshold: number;
}

export interface CrmConfigData {
  enquiryStatuses: CrmEnquiryStatusConfigItem[];
  scoringCriteria: CrmLeadScoringCriteria;
  autoAssignFollowUpHours: number;
}

export interface CrmTimelineEvent {
  id: string;
  eventType:
    | 'enquiry_received'
    | 'staff_assigned'
    | 'note_added'
    | 'follow_up_scheduled'
    | 'follow_up_completed'
    | 'reminder_sent'
    | 'email_sent'
    | 'communication_logged'
    | 'quotation_created'
    | 'order_created'
    | 'status_changed'
    | 'lead_qualified'
    | 'lead_converted'
    | 'buyer_created'
    | 'document_uploaded';
  summary: string;
  actorUserId?: string | null;
  actorName?: string | null;
  actorEmail?: string | null;
  sourceRecordType?: 'enquiry' | 'buyer' | 'quotation' | 'order' | 'document' | 'notification';
  sourceRecordId?: string | null;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

export interface DuplicateBuyerCandidate {
  id: string;
  companyName: string;
  primaryEmail: string;
  country: string;
  phone?: string;
  onboardingStatus: string;
  matchReasons: string[];
}

export interface CrmDashboardKpis {
  totalEnquiries: number;
  newEnquiries: number;
  qualifiedLeads: number;
  activeBuyers: number;
  totalBuyers: number;
  pendingFollowUps: number;
  overdueFollowUps: number;
  convertedEnquiries: number;
  lostEnquiries: number;
  conversionRatePercent: number;
  averageLeadScore: number;
  byStatus: Array<{ status: EnquiryStatus; label: string; count: number }>;
  bySource: Array<{ source: EnquirySource; count: number }>;
  byPriority: Array<{ priority: EnquiryPriority; count: number }>;
  byLeadStage: Array<{ stage: LeadStage; count: number }>;
  byCountry: Array<{ country: string; count: number }>;
  monthlyTrend: Array<{ month: string; enquiries: number; converted: number }>;
}

export interface BuyerClassificationOption {
  value: BuyerClassification;
  label: string;
}

export interface EnquirySummaryRef {
  id: string;
  referenceCode: string;
  type: 'general' | 'rfq';
  source: EnquirySource;
  status: EnquiryStatus;
  priority: EnquiryPriority;
  leadStage: LeadStage;
  leadScore: number;
  companyName: string;
  contactName: string;
  email: string;
  country: string;
  productInterest: string;
  quantity?: string;
  preferredIncoterm?: IncotermCode;
  destinationPort?: string;
  followUpAt?: string | null;
  createdAt: string;
}
