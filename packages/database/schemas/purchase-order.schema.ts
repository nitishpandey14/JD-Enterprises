import mongoose, { Schema, type HydratedDocument, type Model, type Types } from 'mongoose';
import {
  CURRENCIES,
  PAYMENT_STATUSES,
  PO_APPROVAL_STATUSES,
  PURCHASE_ORDER_STATUSES,
  type CurrencyCode,
  type PaymentStatus,
  type PoApprovalStatus,
  type PurchaseOrderStatus,
} from '@jd/shared';
import type { QuotationChargeLine, QuotationLineItem } from './quotation.schema.js';

export interface PurchaseOrderRevisionSnapshot {
  revisionNumber: number;
  revisionNote?: string;
  items: QuotationLineItem[];
  subtotal: number;
  packagingCharges: number;
  freightCharges: number;
  otherCharges: QuotationChargeLine[];
  chargesTotal: number;
  totalAmount: number;
  currency: CurrencyCode;
  deliveryTerms: string;
  paymentTerms: string;
  expectedDeliveryDate?: Date | null;
  revisedBy: Types.ObjectId;
  revisedByName: string;
  revisedAt: Date;
}

export interface PurchaseOrderAttrs {
  poNumber: string;
  supplierId: Types.ObjectId;
  procurementRequestId?: Types.ObjectId | null;
  supplierQuotationId?: Types.ObjectId | null;
  orderId?: Types.ObjectId | null;
  revisionNumber: number;
  revisions: PurchaseOrderRevisionSnapshot[];
  items: QuotationLineItem[];
  subtotal: number;
  packagingCharges: number;
  freightCharges: number;
  otherCharges: QuotationChargeLine[];
  chargesTotal: number;
  totalAmount: number;
  currency: CurrencyCode;
  deliveryTerms: string;
  paymentTerms: string;
  expectedDeliveryDate?: Date | null;
  notes?: string;
  approvalStatus: PoApprovalStatus;
  approvedBy?: Types.ObjectId | null;
  approvedByName?: string | null;
  approvedAt?: Date | null;
  approvalNote?: string;
  status: PurchaseOrderStatus;
  pdfDocumentId?: Types.ObjectId | null;
  paymentStatus: PaymentStatus;
  paymentSummary: {
    totalPaid: number;
    unverifiedPending: number;
    outstandingAmount: number;
    verifiedPaymentCount: number;
  };
  statusHistory: Array<{
    status: PurchaseOrderStatus;
    note?: string;
    changedBy?: Types.ObjectId | null;
    changedByName?: string | null;
    changedAt: Date;
  }>;
  activities: Array<{
    eventType: string;
    summary: string;
    actorUserId?: Types.ObjectId | null;
    actorName?: string | null;
    createdAt: Date;
  }>;
  createdBy?: Types.ObjectId | null;
  updatedBy?: Types.ObjectId | null;
}

export type PurchaseOrderDocument = HydratedDocument<PurchaseOrderAttrs>;

const poItemSchema = new Schema<QuotationLineItem>(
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

const poChargeSchema = new Schema<QuotationChargeLine>(
  {
    label: { type: String, required: true, trim: true, maxlength: 120 },
    amount: { type: Number, required: true, min: 0 },
  },
  { _id: false },
);

const poRevisionSchema = new Schema<PurchaseOrderRevisionSnapshot>(
  {
    revisionNumber: { type: Number, required: true, min: 1 },
    revisionNote: { type: String, trim: true, maxlength: 600 },
    items: { type: [poItemSchema], required: true },
    subtotal: { type: Number, required: true, min: 0 },
    packagingCharges: { type: Number, required: true, default: 0, min: 0 },
    freightCharges: { type: Number, required: true, default: 0, min: 0 },
    otherCharges: { type: [poChargeSchema], default: [] },
    chargesTotal: { type: Number, required: true, default: 0, min: 0 },
    totalAmount: { type: Number, required: true, min: 0 },
    currency: { type: String, enum: CURRENCIES, required: true },
    deliveryTerms: { type: String, required: true, trim: true },
    paymentTerms: { type: String, required: true, trim: true },
    expectedDeliveryDate: { type: Date, default: null },
    revisedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    revisedByName: { type: String, required: true, trim: true },
    revisedAt: { type: Date, default: Date.now },
  },
  { _id: false },
);

const purchaseOrderSchema = new Schema<PurchaseOrderAttrs>(
  {
    poNumber: { type: String, required: true, unique: true, trim: true, uppercase: true },
    supplierId: { type: Schema.Types.ObjectId, ref: 'Supplier', required: true },
    procurementRequestId: {
      type: Schema.Types.ObjectId,
      ref: 'ProcurementRequest',
      default: null,
    },
    supplierQuotationId: {
      type: Schema.Types.ObjectId,
      ref: 'SupplierQuotation',
      default: null,
    },
    orderId: { type: Schema.Types.ObjectId, ref: 'Order', default: null },
    revisionNumber: { type: Number, required: true, default: 1, min: 1 },
    revisions: { type: [poRevisionSchema], default: [] },
    items: { type: [poItemSchema], required: true },
    subtotal: { type: Number, required: true, default: 0, min: 0 },
    packagingCharges: { type: Number, required: true, default: 0, min: 0 },
    freightCharges: { type: Number, required: true, default: 0, min: 0 },
    otherCharges: { type: [poChargeSchema], default: [] },
    chargesTotal: { type: Number, required: true, default: 0, min: 0 },
    totalAmount: { type: Number, required: true, default: 0, min: 0 },
    currency: { type: String, enum: CURRENCIES, required: true, default: 'INR' },
    deliveryTerms: { type: String, required: true, trim: true, maxlength: 400 },
    paymentTerms: { type: String, required: true, trim: true, maxlength: 400 },
    expectedDeliveryDate: { type: Date, default: null },
    notes: { type: String, trim: true, maxlength: 2000 },
    approvalStatus: {
      type: String,
      enum: PO_APPROVAL_STATUSES,
      required: true,
      default: 'not_submitted',
    },
    approvedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    approvedByName: { type: String, trim: true, default: null },
    approvedAt: { type: Date, default: null },
    approvalNote: { type: String, trim: true, maxlength: 600 },
    status: {
      type: String,
      enum: PURCHASE_ORDER_STATUSES,
      required: true,
      default: 'draft',
    },
    pdfDocumentId: { type: Schema.Types.ObjectId, ref: 'Document', default: null },
    paymentStatus: { type: String, enum: PAYMENT_STATUSES, required: true, default: 'pending' },
    paymentSummary: {
      type: {
        totalPaid: { type: Number, required: true, default: 0, min: 0 },
        unverifiedPending: { type: Number, required: true, default: 0, min: 0 },
        outstandingAmount: { type: Number, required: true, default: 0, min: 0 },
        verifiedPaymentCount: { type: Number, required: true, default: 0, min: 0 },
      },
      required: true,
      default: () => ({
        totalPaid: 0,
        unverifiedPending: 0,
        outstandingAmount: 0,
        verifiedPaymentCount: 0,
      }),
    },
    statusHistory: {
      type: [
        {
          status: { type: String, enum: PURCHASE_ORDER_STATUSES, required: true },
          note: { type: String, trim: true, maxlength: 600 },
          changedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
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
          actorName: { type: String, trim: true, default: null },
          createdAt: { type: Date, default: Date.now },
        },
      ],
      default: [],
    },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  {
    collection: 'purchase_orders',
    timestamps: true,
  },
);

purchaseOrderSchema.index({ supplierId: 1, status: 1, createdAt: -1 });
purchaseOrderSchema.index({ approvalStatus: 1, status: 1 });
purchaseOrderSchema.index({ procurementRequestId: 1 });
purchaseOrderSchema.index({ supplierQuotationId: 1 }, { sparse: true });

export const PurchaseOrderModel: Model<PurchaseOrderAttrs> =
  (mongoose.models.PurchaseOrder as Model<PurchaseOrderAttrs>) ||
  mongoose.model<PurchaseOrderAttrs>('PurchaseOrder', purchaseOrderSchema);
