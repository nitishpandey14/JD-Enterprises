import mongoose, { Schema, type HydratedDocument, type Model } from 'mongoose';

export interface CategoryAttrs {
  name: string;
  slug: string;
  description: string;
  isActive: boolean;
  sortOrder: number;
}

export type CategoryDocument = HydratedDocument<CategoryAttrs>;

const categorySchema = new Schema<CategoryAttrs>(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      match: /^[a-z0-9-]+$/,
    },
    description: { type: String, default: '', trim: true, maxlength: 500 },
    isActive: { type: Boolean, required: true, default: true },
    sortOrder: { type: Number, required: true, default: 0 },
  },
  {
    collection: 'categories',
    timestamps: true,
  },
);

categorySchema.index({ isActive: 1, sortOrder: 1 });

export const CategoryModel: Model<CategoryAttrs> =
  (mongoose.models.Category as Model<CategoryAttrs>) ||
  mongoose.model<CategoryAttrs>('Category', categorySchema);
