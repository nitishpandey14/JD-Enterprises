import mongoose, { Schema, type HydratedDocument, type Model, type Types } from 'mongoose';
import {
  ENQUIRY_PRIORITIES,
  ENQUIRY_SOURCES,
  ENQUIRY_STATUSES,
  INCOTERMS,
  LEAD_STAGES,
  type EnquiryPriority,
  type EnquirySource,
  type EnquiryStatus,
  type IncotermCode,
  type LeadStage,
} from '@jd/shared';

export interface EnquiryInternalNote {
  authorId: Types.ObjectId;
  authorName?: string;
  note: string;
  createdAt: Date;
}

export interface EnquiryAttachmentRef {
  documentId?: Types.ObjectId | null;
  filename: string;
  mimeType: string;
  sizeBytes: number;
}

export interface EnquiryActivityEntry {
  eventType: string;
  summary: string;
  actorUserId?: Types.ObjectId | null;
  actorEmail?: string | null;
  actorName?: string | null;
  metadata?: Record<string, unknown>;
  createdAt: Date;
}

export interface EnquiryLeadScoreBreakdownItem {
  key: string;
  label: string;
  points: number;
}

export interface EnquiryAttrs {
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
  productId?: Types.ObjectId | null;
  quantity?: string;
  packagingRequirement?: string;
  preferredIncoterm?: IncotermCode;
  destinationPort?: string;
  message: string;
  attachments: EnquiryAttachmentRef[];
  status: EnquiryStatus;
  leadStage: LeadStage;
  leadScore: number;
  leadScoreBreakdown: EnquiryLeadScoreBreakdownItem[];
  assignedTo?: Types.ObjectId | null;
  buyerId?: Types.ObjectId | null;
  potentialDuplicateBuyerIds: Types.ObjectId[];
  followUpAt?: Date | null;
  followUpNote?: string;
  followUpCompletedAt?: Date | null;
  followUpReminderSentAt?: Date | null;
  qualifiedAt?: Date | null;
  convertedAt?: Date | null;
  lostReason?: string;
  archivedAt?: Date | null;
  internalNotes: EnquiryInternalNote[];
  activities: EnquiryActivityEntry[];
}

export type EnquiryDocument = HydratedDocument<EnquiryAttrs>;

const enquirySchema = new Schema<EnquiryAttrs>(
  {
    referenceCode: { type: String, required: true, unique: true, trim: true, uppercase: true },
    type: { type: String, enum: ['general', 'rfq'], required: true, default: 'rfq' },
    source: { type: String, enum: ENQUIRY_SOURCES, required: true, default: 'website_rfq' },
    priority: { type: String, enum: ENQUIRY_PRIORITIES, required: true, default: 'medium' },
    companyName: { type: String, required: true, trim: true, maxlength: 160 },
    contactName: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, required: true, lowercase: true, trim: true, maxlength: 254 },
    phone: { type: String, required: true, trim: true, maxlength: 40 },
    country: { type: String, required: true, trim: true, maxlength: 100 },
    productInterest: { type: String, required: true, trim: true, maxlength: 160 },
    productId: { type: Schema.Types.ObjectId, ref: 'Product', default: null },
    quantity: { type: String, trim: true, maxlength: 80 },
    packagingRequirement: { type: String, trim: true, maxlength: 160 },
    preferredIncoterm: { type: String, enum: INCOTERMS },
    destinationPort: { type: String, trim: true, maxlength: 120 },
    message: { type: String, required: true, trim: true, maxlength: 3000 },
    attachments: {
      type: [
        {
          documentId: { type: Schema.Types.ObjectId, ref: 'Document', default: null },
          filename: { type: String, required: true, trim: true, maxlength: 255 },
          mimeType: { type: String, required: true, trim: true, maxlength: 120 },
          sizeBytes: { type: Number, required: true, min: 1 },
        },
      ],
      default: [],
    },
    status: { type: String, enum: ENQUIRY_STATUSES, required: true, default: 'new' },
    leadStage: { type: String, enum: LEAD_STAGES, required: true, default: 'new' },
    leadScore: { type: Number, required: true, default: 0, min: 0, max: 100 },
    leadScoreBreakdown: {
      type: [
        {
          key: { type: String, required: true },
          label: { type: String, required: true },
          points: { type: Number, required: true },
        },
      ],
      default: [],
    },
    assignedTo: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    buyerId: { type: Schema.Types.ObjectId, ref: 'Buyer', default: null },
    potentialDuplicateBuyerIds: {
      type: [{ type: Schema.Types.ObjectId, ref: 'Buyer' }],
      default: [],
    },
    followUpAt: { type: Date, default: null },
    followUpNote: { type: String, trim: true, maxlength: 500 },
    followUpCompletedAt: { type: Date, default: null },
    followUpReminderSentAt: { type: Date, default: null },
    qualifiedAt: { type: Date, default: null },
    convertedAt: { type: Date, default: null },
    lostReason: { type: String, trim: true, maxlength: 500 },
    archivedAt: { type: Date, default: null },
    internalNotes: {
      type: [
        {
          authorId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
          authorName: { type: String, trim: true, maxlength: 120 },
          note: { type: String, required: true, trim: true, maxlength: 2000 },
          createdAt: { type: Date, default: Date.now },
        },
      ],
      default: [],
    },
    activities: {
      type: [
        {
          eventType: { type: String, required: true, trim: true, maxlength: 80 },
          summary: { type: String, required: true, trim: true, maxlength: 500 },
          actorUserId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
          actorEmail: { type: String, trim: true, default: null },
          actorName: { type: String, trim: true, default: null },
          metadata: { type: Schema.Types.Mixed, default: {} },
          createdAt: { type: Date, default: Date.now },
        },
      ],
      default: [],
    },
  },
  {
    collection: 'enquiries',
    timestamps: true,
  },
);

enquirySchema.index({ status: 1, createdAt: -1 });
enquirySchema.index({ assignedTo: 1, status: 1 });
enquirySchema.index({ buyerId: 1 });
enquirySchema.index({ email: 1 });
enquirySchema.index({ source: 1, createdAt: -1 });
enquirySchema.index({ priority: 1, status: 1 });
enquirySchema.index({ leadStage: 1, leadScore: -1 });
enquirySchema.index({ followUpAt: 1, status: 1 });

export const EnquiryModel: Model<EnquiryAttrs> =
  (mongoose.models.Enquiry as Model<EnquiryAttrs>) ||
  mongoose.model<EnquiryAttrs>('Enquiry', enquirySchema);
