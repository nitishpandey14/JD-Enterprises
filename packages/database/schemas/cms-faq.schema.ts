import mongoose, { Schema, type HydratedDocument, type Model, type Types } from 'mongoose';

export interface CmsFaqAttrs {
  question: string;
  answer: string;
  category: string;
  sortOrder: number;
  isPublished: boolean;
  updatedBy?: Types.ObjectId | null;
}

export type CmsFaqDocument = HydratedDocument<CmsFaqAttrs>;

const cmsFaqSchema = new Schema<CmsFaqAttrs>(
  {
    question: { type: String, required: true, trim: true, maxlength: 300 },
    answer: { type: String, required: true, trim: true, maxlength: 3000 },
    category: { type: String, required: true, trim: true, default: 'General', maxlength: 80 },
    sortOrder: { type: Number, required: true, default: 0 },
    isPublished: { type: Boolean, required: true, default: false },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  {
    collection: 'cms_faqs',
    timestamps: true,
  },
);

cmsFaqSchema.index({ category: 1, sortOrder: 1 });
cmsFaqSchema.index({ isPublished: 1, sortOrder: 1 });

export const CmsFaqModel: Model<CmsFaqAttrs> =
  (mongoose.models.CmsFaq as Model<CmsFaqAttrs>) ||
  mongoose.model<CmsFaqAttrs>('CmsFaq', cmsFaqSchema);
