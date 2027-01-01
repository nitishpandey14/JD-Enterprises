import mongoose, { Schema, type HydratedDocument, type Model, type Types } from 'mongoose';
import {
  CURRENCIES,
  INCOTERMS,
  QUOTATION_STATUSES,
  type CurrencyCode,
  type IncotermCode,
  type QuotationStatus,
} from '@jd/shared';

export interface QuotationChargeLine {
  label: string;
  amount: number;
}

export interface QuotationLineItem {
  productId?: Types.ObjectId | null;
  productName: string;
  grade: string;
  specifications?: string;
  packaging: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  lineTotal: number;
}

export interface QuotationRevisionSnapshot {
  revisionNumber: number;
  revisionNote?: string;
  items: QuotationLineItem[];
  subtotal: number;
  packagingCharges: number;
  freightCharges: number;
  insuranceCharges: number;
  otherCharges: QuotationChargeLine[];
  chargesTotal: number;
  totalAmount: number;
  currency: CurrencyCode;
  incoterm: IncotermCode;
  portOfLoading: string;
  destinationPort: string;
  paymentTerms: string;
  validUntil: Date;
  notes?: string;
  termsAndConditions?: string;
  pdfDocumentId?: Types.ObjectId | null;
  statusAtSnapshot: QuotationStatus;
  sentAt?: Date | null;
  revisedBy: Types.ObjectId;
  revisedByName: string;
  revisedAt: Date;
}

export interface QuotationBuyerResponseEntry {
  action: 'accepted' | 'rejected' | 'clarification_requested';
  note?: string;
  respondedByUserId: Types.ObjectId;
  respondedByName: string;
  respondedByEmail: string;
  revisionNumber: number;
  respondedAt: Date;
}

export interface QuotationActivityEntry {
  eventType: string;
  summary: string;
  actorUserId?: Types.ObjectId | null;
  actorEmail?: string | null;
  actorName?: string | null;
  metadata?: Record<string, unknown>;
  createdAt: Date;
}

export interface QuotationAttrs {
  quoteNumber: string;
  buyerId: Types.ObjectId;
  enquiryId?: Types.ObjectId | null;
  rfqId?: Types.ObjectId | null;
  revisionNumber: number;
  revisions: QuotationRevisionSnapshot[];
  items: QuotationLineItem[];
  currency: CurrencyCode;
  subtotal: number;
  packagingCharges: number;
  freightCharges: number;
  insuranceCharges: number;
  otherCharges: QuotationChargeLine[];
  chargesTotal: number;
  totalAmount: number;
  incoterm: IncotermCode;
  portOfLoading: string;
  destinationPort: string;
  paymentTerms: string;
  validUntil: Date;
  notes?: string;
  termsAndConditions?: string;
  internalNotes?: string;
  status: QuotationStatus;
  pdfDocumentId?: Types.ObjectId | null;
  sentAt?: Date | null;
  respondedAt?: Date | null;
  respondedByUserId?: Types.ObjectId | null;
  respondedByName?: string | null;
  respondedByEmail?: string | null;
  responseAction?: 'accepted' | 'rejected' | 'clarification_requested' | null;
  responseNote?: string | null;
  buyerResponses: QuotationBuyerResponseEntry[];
  expiryReminderSentAt?: Date | null;
  activities: QuotationActivityEntry[];
  createdBy: Types.ObjectId;
  updatedBy?: Types.ObjectId | null;
}

export type QuotationDocument = HydratedDocument<QuotationAttrs>;

const lineItemSchema = new Schema<QuotationLineItem>(
  {
    productId: { type: Schema.Types.ObjectId, ref: 'Product', default: null },
    productName: { type: String, required: true, trim: true, maxlength: 160 },
    grade: { type: String, required: true, trim: true, maxlength: 120 },
    specifications: { type: String, trim: true, maxlength: 500 },
    packaging: { type: String, required: true, trim: true, maxlength: 160 },
    quantity: { type: Number, required: true, min: 0.001 },
    unit: { type: String, required: true, trim: true, maxlength: 40 },
    unitPrice: { type: Number, required: true, min: 0 },
    lineTotal: { type: Number, required: true, min: 0 },
  },
  { _id: false },
);

const chargeLineSchema = new Schema<QuotationChargeLine>(
  {
    label: { type: String, required: true, trim: true, maxlength: 120 },
    amount: { type: Number, required: true, min: 0 },
  },
  { _id: false },
);

const quotationSchema = new Schema<QuotationAttrs>(
  {
    quoteNumber: { type: String, required: true, unique: true, trim: true, uppercase: true },
    buyerId: { type: Schema.Types.ObjectId, ref: 'Buyer', required: true },
    enquiryId: { type: Schema.Types.ObjectId, ref: 'Enquiry', default: null },
    rfqId: { type: Schema.Types.ObjectId, ref: 'Rfq', default: null },
    revisionNumber: { type: Number, required: true, default: 1, min: 1 },
    revisions: {
      type: [
        {
          revisionNumber: { type: Number, required: true },
          revisionNote: { type: String, trim: true, maxlength: 600 },
          items: { type: [lineItemSchema], required: true },
          subtotal: { type: Number, required: true, min: 0 },
          packagingCharges: { type: Number, required: true, min: 0, default: 0 },
          freightCharges: { type: Number, required: true, min: 0, default: 0 },
          insuranceCharges: { type: Number, required: true, min: 0, default: 0 },
          otherCharges: { type: [chargeLineSchema], default: [] },
          chargesTotal: { type: Number, required: true, min: 0, default: 0 },
          totalAmount: { type: Number, required: true, min: 0, default: 0 },
          currency: { type: String, enum: CURRENCIES, required: true },
          incoterm: { type: String, enum: INCOTERMS, required: true },
          portOfLoading: { type: String, required: true, trim: true },
          destinationPort: { type: String, required: true, trim: true },
          paymentTerms: { type: String, required: true, trim: true },
          validUntil: { type: Date, required: true },
          notes: { type: String, trim: true },
          termsAndConditions: { type: String, trim: true },
          pdfDocumentId: { type: Schema.Types.ObjectId, ref: 'Document', default: null },
          statusAtSnapshot: { type: String, enum: QUOTATION_STATUSES, required: true },
          sentAt: { type: Date, default: null },
          revisedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
          revisedByName: { type: String, required: true, trim: true },
          revisedAt: { type: Date, default: Date.now },
        },
      ],
      default: [],
    },
    items: {
      type: [lineItemSchema],
      required: true,
      validate: {
        validator: (arr: QuotationLineItem[]) => Array.isArray(arr) && arr.length > 0,
        message: 'Quotation must include at least one line item',
      },
    },
    currency: { type: String, enum: CURRENCIES, required: true, default: 'USD' },
    subtotal: { type: Number, required: true, min: 0 },
    packagingCharges: { type: Number, required: true, min: 0, default: 0 },
    freightCharges: { type: Number, required: true, min: 0, default: 0 },
    insuranceCharges: { type: Number, required: true, min: 0, default: 0 },
    otherCharges: { type: [chargeLineSchema], default: [] },
    chargesTotal: { type: Number, required: true, min: 0, default: 0 },
    totalAmount: { type: Number, required: true, min: 0, default: 0 },
    incoterm: { type: String, enum: INCOTERMS, required: true },
    portOfLoading: { type: String, required: true, trim: true, maxlength: 120 },
    destinationPort: { type: String, required: true, trim: true, maxlength: 120 },
    paymentTerms: { type: String, required: true, trim: true, maxlength: 400 },
    validUntil: { type: Date, required: true },
    notes: { type: String, trim: true, maxlength: 2500 },
    termsAndConditions: { type: String, trim: true, maxlength: 4000 },
    internalNotes: { type: String, trim: true, maxlength: 2000 },
    status: { type: String, enum: QUOTATION_STATUSES, required: true, default: 'draft' },
    pdfDocumentId: { type: Schema.Types.ObjectId, ref: 'Document', default: null },
    sentAt: { type: Date, default: null },
    respondedAt: { type: Date, default: null },
    respondedByUserId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    respondedByName: { type: String, trim: true, default: null },
    respondedByEmail: { type: String, trim: true, default: null },
    responseAction: {
      type: String,
      enum: ['accepted', 'rejected', 'clarification_requested', null],
      default: null,
    },
    responseNote: { type: String, trim: true, maxlength: 1500, default: null },
    buyerResponses: {
      type: [
        {
          action: {
            type: String,
            enum: ['accepted', 'rejected', 'clarification_requested'],
            required: true,
          },
          note: { type: String, trim: true, maxlength: 1500 },
          respondedByUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
          respondedByName: { type: String, required: true, trim: true },
          respondedByEmail: { type: String, required: true, trim: true },
          revisionNumber: { type: Number, required: true, min: 1 },
          respondedAt: { type: Date, default: Date.now },
        },
      ],
      default: [],
    },
    expiryReminderSentAt: { type: Date, default: null },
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
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  {
    collection: 'quotations',
    timestamps: true,
  },
);

quotationSchema.pre('validate', function preValidateQuotation(next) {
  if (typeof this.subtotal === 'number') {
    const computedCharges =
      Number(this.packagingCharges ?? 0) +
      Number(this.freightCharges ?? 0) +
      Number(this.insuranceCharges ?? 0) +
      (Array.isArray(this.otherCharges)
        ? this.otherCharges.reduce((acc, c) => acc + Number(c.amount ?? 0), 0)
        : 0);
    if (!this.chargesTotal) {
      this.chargesTotal = Math.round((computedCharges + Number.EPSILON) * 100) / 100;
    }
    if (!this.totalAmount) {
      this.totalAmount =
        Math.round((Number(this.subtotal) + this.chargesTotal + Number.EPSILON) * 100) / 100;
    }
  }
  next();
});

quotationSchema.index({ buyerId: 1, status: 1, createdAt: -1 });
quotationSchema.index({ enquiryId: 1 });
quotationSchema.index({ rfqId: 1 });
quotationSchema.index({ validUntil: 1 });
quotationSchema.index({ currency: 1, status: 1 });

export const QuotationModel: Model<QuotationAttrs> =
  (mongoose.models.Quotation as Model<QuotationAttrs>) ||
  mongoose.model<QuotationAttrs>('Quotation', quotationSchema);
