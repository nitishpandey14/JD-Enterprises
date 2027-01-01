import mongoose, { Schema, type HydratedDocument, type Model, type Types } from 'mongoose';
import {
  CURRENCIES,
  INCOTERMS,
  ORDER_STATUSES,
  PAYMENT_STATUSES,
  type CurrencyCode,
  type IncotermCode,
  type OrderStatus,
  type PaymentStatus,
} from '@jd/shared';
import type { QuotationChargeLine, QuotationLineItem } from './quotation.schema.js';

export interface OrderStatusHistoryEntry {
  previousStatus?: OrderStatus | null;
  status: OrderStatus;
  note?: string;
  changedBy: Types.ObjectId;
  changedByName?: string | null;
  changedAt: Date;
}

export interface OrderInternalNoteEntry {
  authorId: Types.ObjectId;
  authorName: string;
  note: string;
  createdAt: Date;
}

export interface OrderActivityEntry {
  eventType: string;
  summary: string;
  actorUserId?: Types.ObjectId | null;
  actorEmail?: string | null;
  actorName?: string | null;
  metadata?: Record<string, unknown>;
  createdAt: Date;
}

export interface OrderCommercialSnapshot {
  quoteNumber?: string | null;
  acceptedRevisionNumber?: number | null;
  capturedAt: Date;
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
  destinationCountry?: string;
  paymentTerms: string;
  deliveryTerms?: string;
}

export interface OrderPaymentSummary {
  totalPaid: number;
  outstandingAmount: number;
  verifiedPaymentCount: number;
  lastPaymentAt?: Date | null;
}

export interface OrderAttrs {
  orderNumber: string;
  source: 'quotation_conversion' | 'manual_admin';
  quotationId?: Types.ObjectId | null;
  quotationRevisionNumber?: number | null;
  rfqId?: Types.ObjectId | null;
  enquiryId?: Types.ObjectId | null;
  buyerId: Types.ObjectId;
  orderDate: Date;
  expectedDeliveryDate?: Date | null;
  commercialSnapshot: OrderCommercialSnapshot;
  items: QuotationLineItem[];
  subtotal: number;
  packagingCharges: number;
  freightCharges: number;
  insuranceCharges: number;
  otherCharges: QuotationChargeLine[];
  chargesTotal: number;
  currency: CurrencyCode;
  totalAmount: number;
  incoterm: IncotermCode;
  portOfLoading: string;
  destinationPort: string;
  destinationCountry: string;
  paymentTerms: string;
  deliveryTerms?: string;
  poReference?: string;
  proformaInvoiceRef?: string;
  invoiceReference?: string;
  paymentStatus: PaymentStatus;
  paymentSummary: OrderPaymentSummary;
  orderStatus: OrderStatus;
  assignedTo?: Types.ObjectId | null;
  pdfDocumentId?: Types.ObjectId | null;
  internalNotes: OrderInternalNoteEntry[];
  statusHistory: OrderStatusHistoryEntry[];
  activities: OrderActivityEntry[];
  confirmedAt?: Date | null;
  deliveredAt?: Date | null;
  completedAt?: Date | null;
  cancelledAt?: Date | null;
  cancellationReason?: string;
  createdBy: Types.ObjectId;
  updatedBy?: Types.ObjectId | null;
}

export type OrderDocument = HydratedDocument<OrderAttrs>;

const orderItemSchema = new Schema<QuotationLineItem>(
  {
    productId: { type: Schema.Types.ObjectId, ref: 'Product', default: null },
    productName: { type: String, required: true, trim: true, maxlength: 160 },
    grade: { type: String, required: true, trim: true, maxlength: 120 },
    specifications: { type: String, trim: true, maxlength: 500 },
    packaging: { type: String, required: true, trim: true, maxlength: 120 },
    quantity: { type: Number, required: true, min: 0.001 },
    unit: { type: String, required: true, trim: true, maxlength: 40 },
    unitPrice: { type: Number, required: true, min: 0 },
    lineTotal: { type: Number, required: true, min: 0 },
  },
  { _id: false },
);

const orderChargeLineSchema = new Schema<QuotationChargeLine>(
  {
    label: { type: String, required: true, trim: true, maxlength: 120 },
    amount: { type: Number, required: true, min: 0 },
  },
  { _id: false },
);

const commercialSnapshotSchema = new Schema<OrderCommercialSnapshot>(
  {
    quoteNumber: { type: String, trim: true, default: null },
    acceptedRevisionNumber: { type: Number, default: null },
    capturedAt: { type: Date, required: true, default: Date.now },
    items: { type: [orderItemSchema], required: true },
    subtotal: { type: Number, required: true, min: 0 },
    packagingCharges: { type: Number, required: true, default: 0, min: 0 },
    freightCharges: { type: Number, required: true, default: 0, min: 0 },
    insuranceCharges: { type: Number, required: true, default: 0, min: 0 },
    otherCharges: { type: [orderChargeLineSchema], default: [] },
    chargesTotal: { type: Number, required: true, default: 0, min: 0 },
    totalAmount: { type: Number, required: true, min: 0 },
    currency: { type: String, enum: CURRENCIES, required: true },
    incoterm: { type: String, enum: INCOTERMS, required: true },
    portOfLoading: { type: String, required: true, trim: true },
    destinationPort: { type: String, required: true, trim: true },
    destinationCountry: { type: String, trim: true, default: '' },
    paymentTerms: { type: String, required: true, trim: true },
    deliveryTerms: { type: String, trim: true },
  },
  { _id: false },
);

const orderSchema = new Schema<OrderAttrs>(
  {
    orderNumber: { type: String, required: true, unique: true, trim: true, uppercase: true },
    source: {
      type: String,
      enum: ['quotation_conversion', 'manual_admin'],
      required: true,
      default: 'quotation_conversion',
    },
    quotationId: { type: Schema.Types.ObjectId, ref: 'Quotation', default: null },
    quotationRevisionNumber: { type: Number, default: null },
    rfqId: { type: Schema.Types.ObjectId, ref: 'Rfq', default: null },
    enquiryId: { type: Schema.Types.ObjectId, ref: 'Enquiry', default: null },
    buyerId: { type: Schema.Types.ObjectId, ref: 'Buyer', required: true },
    orderDate: { type: Date, required: true, default: Date.now },
    expectedDeliveryDate: { type: Date, default: null },
    commercialSnapshot: { type: commercialSnapshotSchema, required: true },
    items: { type: [orderItemSchema], required: true },
    subtotal: { type: Number, required: true, default: 0, min: 0 },
    packagingCharges: { type: Number, required: true, default: 0, min: 0 },
    freightCharges: { type: Number, required: true, default: 0, min: 0 },
    insuranceCharges: { type: Number, required: true, default: 0, min: 0 },
    otherCharges: { type: [orderChargeLineSchema], default: [] },
    chargesTotal: { type: Number, required: true, default: 0, min: 0 },
    currency: { type: String, enum: CURRENCIES, required: true },
    totalAmount: { type: Number, required: true, min: 0 },
    incoterm: { type: String, enum: INCOTERMS, required: true },
    portOfLoading: { type: String, required: true, trim: true },
    destinationPort: { type: String, required: true, trim: true },
    destinationCountry: { type: String, trim: true, default: '' },
    paymentTerms: { type: String, required: true, trim: true },
    deliveryTerms: { type: String, trim: true, maxlength: 1000 },
    poReference: { type: String, trim: true, maxlength: 120 },
    proformaInvoiceRef: { type: String, trim: true, maxlength: 120 },
    invoiceReference: { type: String, trim: true, maxlength: 120 },
    paymentStatus: { type: String, enum: PAYMENT_STATUSES, required: true, default: 'pending' },
    paymentSummary: {
      type: {
        totalPaid: { type: Number, required: true, default: 0, min: 0 },
        outstandingAmount: { type: Number, required: true, default: 0, min: 0 },
        verifiedPaymentCount: { type: Number, required: true, default: 0, min: 0 },
        lastPaymentAt: { type: Date, default: null },
      },
      required: true,
      default: () => ({
        totalPaid: 0,
        outstandingAmount: 0,
        verifiedPaymentCount: 0,
        lastPaymentAt: null,
      }),
    },
    orderStatus: { type: String, enum: ORDER_STATUSES, required: true, default: 'confirmed' },
    assignedTo: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    pdfDocumentId: { type: Schema.Types.ObjectId, ref: 'Document', default: null },
    internalNotes: {
      type: [
        {
          authorId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
          authorName: { type: String, required: true, trim: true, maxlength: 120 },
          note: { type: String, required: true, trim: true, maxlength: 2000 },
          createdAt: { type: Date, default: Date.now },
        },
      ],
      default: [],
    },
    statusHistory: {
      type: [
        {
          previousStatus: { type: String, enum: ORDER_STATUSES, default: null },
          status: { type: String, enum: ORDER_STATUSES, required: true },
          note: { type: String, trim: true, maxlength: 500 },
          changedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
          changedByName: { type: String, trim: true, default: null },
          changedAt: { type: Date, default: Date.now },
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
    confirmedAt: { type: Date, default: Date.now },
    deliveredAt: { type: Date, default: null },
    completedAt: { type: Date, default: null },
    cancelledAt: { type: Date, default: null },
    cancellationReason: { type: String, trim: true, maxlength: 500 },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  {
    collection: 'orders',
    timestamps: true,
  },
);

orderSchema.pre('validate', function (next) {
  if (!this.subtotal && Array.isArray(this.items) && this.items.length > 0) {
    this.subtotal = this.items.reduce((acc, it) => acc + (Number(it.lineTotal) || 0), 0);
  }
  const otherSum = (this.otherCharges ?? []).reduce((acc, c) => acc + (Number(c.amount) || 0), 0);
  if (!this.chargesTotal) {
    this.chargesTotal =
      (Number(this.packagingCharges) || 0) +
      (Number(this.freightCharges) || 0) +
      (Number(this.insuranceCharges) || 0) +
      otherSum;
  }
  if (!this.commercialSnapshot) {
    this.commercialSnapshot = {
      quoteNumber: null,
      acceptedRevisionNumber: this.quotationRevisionNumber ?? null,
      capturedAt: new Date(),
      items: this.items,
      subtotal: this.subtotal,
      packagingCharges: this.packagingCharges ?? 0,
      freightCharges: this.freightCharges ?? 0,
      insuranceCharges: this.insuranceCharges ?? 0,
      otherCharges: this.otherCharges ?? [],
      chargesTotal: this.chargesTotal ?? 0,
      totalAmount: this.totalAmount,
      currency: this.currency,
      incoterm: this.incoterm,
      portOfLoading: this.portOfLoading,
      destinationPort: this.destinationPort,
      destinationCountry: this.destinationCountry ?? '',
      paymentTerms: this.paymentTerms,
      deliveryTerms: this.deliveryTerms,
    };
  }
  if (!this.paymentSummary) {
    this.paymentSummary = {
      totalPaid: 0,
      outstandingAmount: this.totalAmount ?? 0,
      verifiedPaymentCount: 0,
      lastPaymentAt: null,
    };
  } else if (
    this.isNew &&
    this.paymentSummary.outstandingAmount === 0 &&
    (this.paymentSummary.totalPaid ?? 0) === 0 &&
    (this.totalAmount ?? 0) > 0
  ) {
    this.paymentSummary.outstandingAmount = this.totalAmount;
  }
  next();
});

orderSchema.index(
  { quotationId: 1 },
  { unique: true, partialFilterExpression: { quotationId: { $type: 'objectId' } } },
);
orderSchema.index({ buyerId: 1, orderStatus: 1, createdAt: -1 });
orderSchema.index({ assignedTo: 1, orderStatus: 1 });
orderSchema.index({ destinationCountry: 1, orderStatus: 1 });
orderSchema.index({ paymentStatus: 1, createdAt: -1 });
orderSchema.index({ orderDate: -1 });

export const OrderModel: Model<OrderAttrs> =
  (mongoose.models.Order as Model<OrderAttrs>) || mongoose.model<OrderAttrs>('Order', orderSchema);
