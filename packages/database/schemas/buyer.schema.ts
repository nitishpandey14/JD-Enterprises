import mongoose, { Schema, type HydratedDocument, type Model, type Types } from 'mongoose';
import {
  BUYER_CLASSIFICATIONS,
  CURRENCIES,
  INCOTERMS,
  type BuyerClassification,
  type CurrencyCode,
  type IncotermCode,
} from '@jd/shared';

export interface BuyerContact {
  name: string;
  role?: string;
  email: string;
  phone?: string;
  isPrimary: boolean;
}

export interface BuyerCommunicationLog {
  authorId: Types.ObjectId;
  authorName?: string;
  channel: 'email' | 'phone' | 'whatsapp' | 'meeting' | 'portal';
  summary: string;
  createdAt: Date;
}

export interface BuyerInternalNote {
  authorId: Types.ObjectId;
  authorName?: string;
  note: string;
  createdAt: Date;
}

export interface BuyerActivityEntry {
  eventType: string;
  summary: string;
  channel?: string;
  actorUserId?: Types.ObjectId | null;
  actorEmail?: string | null;
  actorName?: string | null;
  metadata?: Record<string, unknown>;
  createdAt: Date;
}

export interface BuyerAttrs {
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
  accountOwnerId?: Types.ObjectId | null;
  leadSource?: string;
  convertedFromEnquiryId?: Types.ObjectId | null;
  contacts: BuyerContact[];
  preferredIncoterms?: IncotermCode;
  preferredCurrency: CurrencyCode;
  onboardingStatus: 'lead' | 'invited' | 'active' | 'suspended';
  invitationTokenHash?: string | null;
  invitationExpiresAt?: Date | null;
  notes: BuyerInternalNote[];
  communicationLogs: BuyerCommunicationLog[];
  activities: BuyerActivityEntry[];
  archivedAt?: Date | null;
  createdBy?: Types.ObjectId | null;
}

export type BuyerDocument = HydratedDocument<BuyerAttrs>;

const buyerSchema = new Schema<BuyerAttrs>(
  {
    companyName: { type: String, required: true, trim: true, maxlength: 180 },
    country: { type: String, required: true, trim: true, maxlength: 100 },
    region: { type: String, trim: true, maxlength: 100 },
    city: { type: String, trim: true, maxlength: 100 },
    address: { type: String, trim: true, maxlength: 400 },
    primaryEmail: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 254,
    },
    phone: { type: String, trim: true, maxlength: 40 },
    website: { type: String, trim: true, maxlength: 240 },
    businessType: { type: String, trim: true, maxlength: 120 },
    classification: { type: String, enum: BUYER_CLASSIFICATIONS },
    productInterests: { type: [String], default: [] },
    preferredPackaging: { type: [String], default: [] },
    destinationPorts: { type: [String], default: [] },
    communicationPreference: {
      type: String,
      enum: ['email', 'phone', 'whatsapp'],
      required: true,
      default: 'email',
    },
    accountOwnerId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    leadSource: { type: String, trim: true, maxlength: 80 },
    convertedFromEnquiryId: { type: Schema.Types.ObjectId, ref: 'Enquiry', default: null },
    contacts: {
      type: [
        {
          name: { type: String, required: true, trim: true },
          role: { type: String, trim: true },
          email: { type: String, required: true, lowercase: true, trim: true },
          phone: { type: String, trim: true },
          isPrimary: { type: Boolean, default: false },
        },
      ],
      default: [],
    },
    preferredIncoterms: { type: String, enum: INCOTERMS },
    preferredCurrency: { type: String, enum: CURRENCIES, required: true, default: 'USD' },
    onboardingStatus: {
      type: String,
      enum: ['lead', 'invited', 'active', 'suspended'],
      required: true,
      default: 'lead',
    },
    invitationTokenHash: { type: String, default: null, select: false },
    invitationExpiresAt: { type: Date, default: null },
    notes: {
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
    communicationLogs: {
      type: [
        {
          authorId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
          authorName: { type: String, trim: true, maxlength: 120 },
          channel: {
            type: String,
            enum: ['email', 'phone', 'whatsapp', 'meeting', 'portal'],
            required: true,
          },
          summary: { type: String, required: true, trim: true, maxlength: 2000 },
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
          channel: { type: String, trim: true, maxlength: 40 },
          actorUserId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
          actorEmail: { type: String, trim: true, default: null },
          actorName: { type: String, trim: true, default: null },
          metadata: { type: Schema.Types.Mixed, default: {} },
          createdAt: { type: Date, default: Date.now },
        },
      ],
      default: [],
    },
    archivedAt: { type: Date, default: null },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  {
    collection: 'buyers',
    timestamps: true,
  },
);

buyerSchema.index({ companyName: 1, country: 1 });
buyerSchema.index({ onboardingStatus: 1 });
buyerSchema.index({ accountOwnerId: 1, onboardingStatus: 1 });
buyerSchema.index({ country: 1, region: 1 });
buyerSchema.index({ invitationTokenHash: 1 }, { sparse: true });

export const BuyerModel: Model<BuyerAttrs> =
  (mongoose.models.Buyer as Model<BuyerAttrs>) || mongoose.model<BuyerAttrs>('Buyer', buyerSchema);
