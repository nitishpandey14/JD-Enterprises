import mongoose, { Schema, type HydratedDocument, type Model, type Types } from 'mongoose';
import {
  INCOTERMS,
  RFQ_STATUSES,
  type IncotermCode,
  type RfqStatus,
} from '@jd/shared';

export interface RfqLineItem {
  productId?: Types.ObjectId | null;
  productName: string;
  grade: string;
  specifications?: string;
  quantity: number;
  unit: string;
  packagingRequirement?: string;
}

export interface RfqAttachmentRef {
  documentId?: Types.ObjectId | null;
  filename: string;
  mimeType: string;
  sizeBytes: number;
}

export interface RfqCommentEntry {
  authorId: Types.ObjectId;
  authorName: string;
  comment: string;
  isBuyerVisible: boolean;
  createdAt: Date;
}

export interface RfqStatusHistoryEntry {
  status: RfqStatus;
  changedByUserId?: Types.ObjectId | null;
  changedByName?: string | null;
  note?: string;
  createdAt: Date;
}

export interface RfqActivityEntry {
  eventType: string;
  summary: string;
  actorUserId?: Types.ObjectId | null;
  actorEmail?: string | null;
  actorName?: string | null;
  metadata?: Record<string, unknown>;
  createdAt: Date;
}

export interface RfqAttrs {
  rfqNumber: string;
  buyerId: Types.ObjectId;
  enquiryId?: Types.ObjectId | null;
  source: 'buyer_portal' | 'admin_panel' | 'converted_enquiry';
  items: RfqLineItem[];
  destinationCountry: string;
  destinationPort: string;
  preferredDeliveryDate?: Date | null;
  incoterm: IncotermCode;
  paymentPreferences?: string;
  buyerNotes?: string;
  attachments: RfqAttachmentRef[];
  status: RfqStatus;
  assignedTo?: Types.ObjectId | null;
  quotationId?: Types.ObjectId | null;
  comments: RfqCommentEntry[];
  statusHistory: RfqStatusHistoryEntry[];
  activities: RfqActivityEntry[];
  createdBy?: Types.ObjectId | null;
  updatedBy?: Types.ObjectId | null;
}

export type RfqDocument = HydratedDocument<RfqAttrs>;

const rfqLineItemSchema = new Schema<RfqLineItem>(
  {
    productId: { type: Schema.Types.ObjectId, ref: 'Product', default: null },
    productName: { type: String, required: true, trim: true, maxlength: 160 },
    grade: { type: String, required: true, trim: true, maxlength: 120 },
    specifications: { type: String, trim: true, maxlength: 500 },
    quantity: { type: Number, required: true, min: 0.001 },
    unit: { type: String, required: true, trim: true, maxlength: 40, default: 'MT' },
    packagingRequirement: { type: String, trim: true, maxlength: 160 },
  },
  { _id: false },
);

const rfqSchema = new Schema<RfqAttrs>(
  {
    rfqNumber: { type: String, required: true, unique: true, trim: true, uppercase: true },
    buyerId: { type: Schema.Types.ObjectId, ref: 'Buyer', required: true },
    enquiryId: { type: Schema.Types.ObjectId, ref: 'Enquiry', default: null },
    source: {
      type: String,
      enum: ['buyer_portal', 'admin_panel', 'converted_enquiry'],
      required: true,
      default: 'buyer_portal',
    },
    items: {
      type: [rfqLineItemSchema],
      required: true,
      validate: {
        validator: (arr: RfqLineItem[]) => Array.isArray(arr) && arr.length > 0,
        message: 'RFQ must include at least one product line item',
      },
    },
    destinationCountry: { type: String, required: true, trim: true, maxlength: 100 },
    destinationPort: { type: String, required: true, trim: true, maxlength: 120 },
    preferredDeliveryDate: { type: Date, default: null },
    incoterm: { type: String, enum: INCOTERMS, required: true, default: 'CIF' },
    paymentPreferences: { type: String, trim: true, maxlength: 300 },
    buyerNotes: { type: String, trim: true, maxlength: 2500 },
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
    status: { type: String, enum: RFQ_STATUSES, required: true, default: 'submitted' },
    assignedTo: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    quotationId: { type: Schema.Types.ObjectId, ref: 'Quotation', default: null },
    comments: {
      type: [
        {
          authorId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
          authorName: { type: String, required: true, trim: true, maxlength: 120 },
          comment: { type: String, required: true, trim: true, maxlength: 2000 },
          isBuyerVisible: { type: Boolean, required: true, default: false },
          createdAt: { type: Date, default: Date.now },
        },
      ],
      default: [],
    },
    statusHistory: {
      type: [
        {
          status: { type: String, enum: RFQ_STATUSES, required: true },
          changedByUserId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
          changedByName: { type: String, trim: true, default: null },
          note: { type: String, trim: true, maxlength: 500 },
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
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  {
    collection: 'rfqs',
    timestamps: true,
  },
);

rfqSchema.index({ buyerId: 1, status: 1, createdAt: -1 });
rfqSchema.index({ enquiryId: 1 });
rfqSchema.index({ assignedTo: 1, status: 1 });
rfqSchema.index({ destinationCountry: 1, status: 1 });
rfqSchema.index({ preferredDeliveryDate: 1 });

export const RfqModel: Model<RfqAttrs> =
  (mongoose.models.Rfq as Model<RfqAttrs>) || mongoose.model<RfqAttrs>('Rfq', rfqSchema);
