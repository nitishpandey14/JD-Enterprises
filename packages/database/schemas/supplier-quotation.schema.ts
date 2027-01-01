import mongoose, { Schema, type HydratedDocument, type Model, type Types } from 'mongoose';
import {
  CURRENCIES,
  SUPPLIER_QUOTATION_STATUSES,
  type CurrencyCode,
  type SupplierQuotationStatus,
} from '@jd/shared';
import type { QuotationChargeLine, QuotationLineItem } from './quotation.schema.js';

export interface SupplierQuotationAttrs {
  quoteNumber: string;
  procurementRequestId?: Types.ObjectId | null;
  supplierId: Types.ObjectId;
  items: QuotationLineItem[];
  packagingCharges: number;
  freightCharges: number;
  otherCharges: QuotationChargeLine[];
  subtotal: number;
  totalAmount: number;
  currency: CurrencyCode;
  deliveryTerms: string;
  paymentTerms: string;
  validUntil: Date;
  notes?: string;
  supportingDocumentIds: Types.ObjectId[];
  status: SupplierQuotationStatus;
  createdBy?: Types.ObjectId | null;
}

export type SupplierQuotationDocument = HydratedDocument<SupplierQuotationAttrs>;

const sqItemSchema = new Schema<QuotationLineItem>(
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

const sqChargeSchema = new Schema<QuotationChargeLine>(
  {
    label: { type: String, required: true, trim: true, maxlength: 120 },
    amount: { type: Number, required: true, min: 0 },
  },
  { _id: false },
);

const supplierQuotationSchema = new Schema<SupplierQuotationAttrs>(
  {
    quoteNumber: { type: String, required: true, unique: true, trim: true, uppercase: true },
    procurementRequestId: {
      type: Schema.Types.ObjectId,
      ref: 'ProcurementRequest',
      default: null,
    },
    supplierId: { type: Schema.Types.ObjectId, ref: 'Supplier', required: true },
    items: { type: [sqItemSchema], required: true },
    packagingCharges: { type: Number, required: true, default: 0, min: 0 },
    freightCharges: { type: Number, required: true, default: 0, min: 0 },
    otherCharges: { type: [sqChargeSchema], default: [] },
    subtotal: { type: Number, required: true, default: 0, min: 0 },
    totalAmount: { type: Number, required: true, default: 0, min: 0 },
    currency: { type: String, enum: CURRENCIES, required: true, default: 'INR' },
    deliveryTerms: { type: String, required: true, trim: true, maxlength: 300 },
    paymentTerms: { type: String, required: true, trim: true, maxlength: 400 },
    validUntil: { type: Date, required: true },
    notes: { type: String, trim: true, maxlength: 2000 },
    supportingDocumentIds: {
      type: [{ type: Schema.Types.ObjectId, ref: 'Document' }],
      default: [],
    },
    status: {
      type: String,
      enum: SUPPLIER_QUOTATION_STATUSES,
      required: true,
      default: 'received',
    },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  {
    collection: 'supplier_quotations',
    timestamps: true,
  },
);

supplierQuotationSchema.index({ procurementRequestId: 1, status: 1 });
supplierQuotationSchema.index({ supplierId: 1, createdAt: -1 });

export const SupplierQuotationModel: Model<SupplierQuotationAttrs> =
  (mongoose.models.SupplierQuotation as Model<SupplierQuotationAttrs>) ||
  mongoose.model<SupplierQuotationAttrs>('SupplierQuotation', supplierQuotationSchema);
