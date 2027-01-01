import mongoose, { Schema, type HydratedDocument, type Model, type Types } from 'mongoose';
import { PRODUCT_STATUSES, type ProductStatus } from '@jd/shared';

export interface ProductSpec {
  key: string;
  value: string;
  unit?: string;
}

export interface ProductVariety {
  name: string;
  grade: string;
  grainLength?: string;
  moistureMax: string;
  brokenMax?: string;
  proteinMin?: string;
  notes?: string;
}

export interface ProductImageRef {
  mediaAssetId?: Types.ObjectId | null;
  url: string;
  alt: string;
  isPrimary: boolean;
}

export interface ProductAttrs {
  name: string;
  slug: string;
  sku?: string;
  categoryId: Types.ObjectId;
  tagline?: string;
  shortDescription: string;
  description: string;
  origin: string;
  hsCodeNote?: string;
  grades: string[];
  varieties: ProductVariety[];
  specifications: ProductSpec[];
  packagingOptions: string[];
  moq: {
    quantity: number;
    unit: string;
    containerNote?: string;
  };
  images: ProductImageRef[];
  status: ProductStatus;
  visibility: 'public' | 'private';
  featured: boolean;
  publishedAt?: Date | null;
  archivedAt?: Date | null;
  seo?: {
    title?: string;
    description?: string;
  };
  createdBy?: Types.ObjectId | null;
  updatedBy?: Types.ObjectId | null;
}

export type ProductDocument = HydratedDocument<ProductAttrs>;

const productSchema = new Schema<ProductAttrs>(
  {
    name: { type: String, required: true, trim: true, maxlength: 160 },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      match: /^[a-z0-9-]+$/,
    },
    sku: { type: String, trim: true, uppercase: true, maxlength: 60 },
    categoryId: { type: Schema.Types.ObjectId, ref: 'Category', required: true },
    tagline: { type: String, trim: true, maxlength: 240 },
    shortDescription: { type: String, required: true, trim: true, maxlength: 500 },
    description: { type: String, required: true, trim: true, maxlength: 8000 },
    origin: { type: String, required: true, trim: true, maxlength: 160 },
    hsCodeNote: { type: String, trim: true, maxlength: 200 },
    grades: {
      type: [String],
      required: true,
      validate: {
        validator: (arr: string[]) => Array.isArray(arr) && arr.length > 0,
        message: 'At least one product grade is required',
      },
    },
    varieties: {
      type: [
        {
          name: { type: String, required: true, trim: true },
          grade: { type: String, required: true, trim: true },
          grainLength: { type: String, trim: true },
          moistureMax: { type: String, required: true, trim: true },
          brokenMax: { type: String, trim: true },
          proteinMin: { type: String, trim: true },
          notes: { type: String, trim: true },
        },
      ],
      default: [],
    },
    specifications: {
      type: [
        {
          key: { type: String, required: true, trim: true },
          value: { type: String, required: true, trim: true },
          unit: { type: String, trim: true },
        },
      ],
      default: [],
    },
    packagingOptions: { type: [String], default: [] },
    moq: {
      quantity: { type: Number, required: true, min: 0.01 },
      unit: { type: String, required: true, trim: true, maxlength: 40 },
      containerNote: { type: String, trim: true, maxlength: 200 },
    },
    images: {
      type: [
        {
          mediaAssetId: { type: Schema.Types.ObjectId, ref: 'MediaAsset', default: null },
          url: { type: String, required: true, trim: true },
          alt: { type: String, required: true, trim: true },
          isPrimary: { type: Boolean, default: false },
        },
      ],
      default: [],
    },
    status: { type: String, enum: PRODUCT_STATUSES, required: true, default: 'draft' },
    visibility: { type: String, enum: ['public', 'private'], required: true, default: 'public' },
    featured: { type: Boolean, required: true, default: false },
    publishedAt: { type: Date, default: null },
    archivedAt: { type: Date, default: null },
    seo: {
      title: { type: String, trim: true, maxlength: 120 },
      description: { type: String, trim: true, maxlength: 320 },
    },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  {
    collection: 'products',
    timestamps: true,
  },
);

productSchema.index({ sku: 1 }, { unique: true, sparse: true });
productSchema.index({ categoryId: 1, status: 1 });
productSchema.index({ status: 1, visibility: 1, featured: -1 });
productSchema.index({ name: 'text', shortDescription: 'text', origin: 'text' });

export const ProductModel: Model<ProductAttrs> =
  (mongoose.models.Product as Model<ProductAttrs>) ||
  mongoose.model<ProductAttrs>('Product', productSchema);
