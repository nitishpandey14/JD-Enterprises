import mongoose, { Schema, type HydratedDocument, type Model, type Types } from 'mongoose';
import {
  SUPPLIER_BUSINESS_TYPES,
  SUPPLIER_VERIFIED_STATUSES,
  type SupplierBusinessType,
  type SupplierVerifiedStatus,
} from '@jd/shared';

export interface SupplierContact {
  name: string;
  role?: string;
  email?: string;
  phone: string;
  isPrimary?: boolean;
}

export interface SupplierInternalNote {
  authorId: Types.ObjectId;
  authorName: string;
  note: string;
  createdAt: Date;
}

export interface SupplierActivityEntry {
  eventType: string;
  summary: string;
  actorUserId?: Types.ObjectId | null;
  actorName?: string | null;
  actorEmail?: string | null;
  metadata?: Record<string, unknown>;
  createdAt: Date;
}

export interface SupplierAttrs {
  supplierCode: string;
  companyName: string;
  businessType: SupplierBusinessType;
  location: string;
  state: string;
  country: string;
  region?: string;
  address?: string;
  email?: string;
  phone?: string;
  website?: string;
  productCategories: Array<'rice' | 'soybean' | 'other'>;
  productsSupplied: string[];
  contacts: SupplierContact[];
  verifiedStatus: SupplierVerifiedStatus;
  verifiedBy?: Types.ObjectId | null;
  verifiedByName?: string | null;
  verifiedAt?: Date | null;
  verificationNote?: string;
  isActive: boolean;
  notes?: string;
  internalNotes: SupplierInternalNote[];
  activities: SupplierActivityEntry[];
  createdBy?: Types.ObjectId | null;
  updatedBy?: Types.ObjectId | null;
}

export type SupplierDocument = HydratedDocument<SupplierAttrs>;

const supplierSchema = new Schema<SupplierAttrs>(
  {
    supplierCode: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
    },
    companyName: { type: String, required: true, trim: true, maxlength: 180 },
    businessType: {
      type: String,
      enum: SUPPLIER_BUSINESS_TYPES,
      required: true,
      default: 'mill',
    },
    location: { type: String, required: true, trim: true, maxlength: 120 },
    state: { type: String, required: true, trim: true, maxlength: 100 },
    country: { type: String, required: true, trim: true, default: 'India', maxlength: 100 },
    region: { type: String, trim: true, maxlength: 100 },
    address: { type: String, trim: true, maxlength: 400 },
    email: { type: String, lowercase: true, trim: true, maxlength: 254 },
    phone: { type: String, trim: true, maxlength: 40 },
    website: { type: String, trim: true, maxlength: 240 },
    productCategories: {
      type: [{ type: String, enum: ['rice', 'soybean', 'other'] }],
      default: ['rice'],
    },
    productsSupplied: { type: [String], required: true, default: [] },
    contacts: {
      type: [
        {
          name: { type: String, required: true, trim: true },
          role: { type: String, trim: true },
          email: { type: String, lowercase: true, trim: true },
          phone: { type: String, required: true, trim: true },
          isPrimary: { type: Boolean, default: false },
        },
      ],
      default: [],
    },
    verifiedStatus: {
      type: String,
      enum: SUPPLIER_VERIFIED_STATUSES,
      required: true,
      default: 'pending',
    },
    verifiedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    verifiedByName: { type: String, trim: true, default: null },
    verifiedAt: { type: Date, default: null },
    verificationNote: { type: String, trim: true, maxlength: 600 },
    isActive: { type: Boolean, required: true, default: true },
    notes: { type: String, trim: true, maxlength: 2000 },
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
    activities: {
      type: [
        {
          eventType: { type: String, required: true, trim: true, maxlength: 80 },
          summary: { type: String, required: true, trim: true, maxlength: 500 },
          actorUserId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
          actorName: { type: String, trim: true, default: null },
          actorEmail: { type: String, trim: true, default: null },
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
    collection: 'suppliers',
    timestamps: true,
  },
);

supplierSchema.pre('validate', function (next) {
  if (!this.supplierCode) {
    const suffix = String(Math.floor(10000 + Math.random() * 90000));
    this.supplierCode = `JDE-SUP-${new Date().getUTCFullYear()}-${suffix}`;
  }
  next();
});

supplierSchema.index({ companyName: 1 });
supplierSchema.index({ productsSupplied: 1, verifiedStatus: 1 });
supplierSchema.index({ isActive: 1, verifiedStatus: 1 });

export const SupplierModel: Model<SupplierAttrs> =
  (mongoose.models.Supplier as Model<SupplierAttrs>) ||
  mongoose.model<SupplierAttrs>('Supplier', supplierSchema);
