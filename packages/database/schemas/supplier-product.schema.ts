import mongoose, { Schema, type HydratedDocument, type Model, type Types } from 'mongoose';
import { CURRENCIES, type CurrencyCode } from '@jd/shared';

export interface SupplierProductAttrs {
  supplierId: Types.ObjectId;
  productId?: Types.ObjectId | null;
  category: 'rice' | 'soybean' | 'other';
  productName: string;
  grade: string;
  specifications?: string;
  availableQuantity: number;
  unit: string;
  packaging: string;
  origin: string;
  indicativePrice: number;
  currency: CurrencyCode;
  availableFrom?: Date | null;
  availableUntil?: Date | null;
  qualityDocumentIds: Types.ObjectId[];
  isActive: boolean;
  createdBy?: Types.ObjectId | null;
}

export type SupplierProductDocument = HydratedDocument<SupplierProductAttrs>;

const supplierProductSchema = new Schema<SupplierProductAttrs>(
  {
    supplierId: { type: Schema.Types.ObjectId, ref: 'Supplier', required: true },
    productId: { type: Schema.Types.ObjectId, ref: 'Product', default: null },
    category: { type: String, enum: ['rice', 'soybean', 'other'], required: true, default: 'rice' },
    productName: { type: String, required: true, trim: true, maxlength: 160 },
    grade: { type: String, required: true, trim: true, maxlength: 120 },
    specifications: { type: String, trim: true, maxlength: 600 },
    availableQuantity: { type: Number, required: true, min: 0 },
    unit: { type: String, required: true, trim: true, maxlength: 40, default: 'MT' },
    packaging: { type: String, required: true, trim: true, maxlength: 160 },
    origin: { type: String, required: true, trim: true, maxlength: 120 },
    indicativePrice: { type: Number, required: true, min: 0 },
    currency: { type: String, enum: CURRENCIES, required: true, default: 'INR' },
    availableFrom: { type: Date, default: null },
    availableUntil: { type: Date, default: null },
    qualityDocumentIds: { type: [{ type: Schema.Types.ObjectId, ref: 'Document' }], default: [] },
    isActive: { type: Boolean, required: true, default: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  {
    collection: 'supplier_products',
    timestamps: true,
  },
);

supplierProductSchema.index({ supplierId: 1, category: 1, isActive: 1 });
supplierProductSchema.index({ productId: 1 });

export const SupplierProductModel: Model<SupplierProductAttrs> =
  (mongoose.models.SupplierProduct as Model<SupplierProductAttrs>) ||
  mongoose.model<SupplierProductAttrs>('SupplierProduct', supplierProductSchema);
