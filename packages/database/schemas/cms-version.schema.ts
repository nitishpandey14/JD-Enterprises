import mongoose, { Schema, type HydratedDocument, type Model, type Types } from 'mongoose';

export interface CmsVersionAttrs {
  entityType: 'page' | 'site_settings' | 'navigation' | 'theme' | 'faq';
  entityId: string;
  versionNumber: number;
  snapshot: Record<string, unknown>;
  changeSummary: string;
  publishedBy?: Types.ObjectId | null;
  publishedAt: Date;
}

export type CmsVersionDocument = HydratedDocument<CmsVersionAttrs>;

const cmsVersionSchema = new Schema<CmsVersionAttrs>(
  {
    entityType: {
      type: String,
      enum: ['page', 'site_settings', 'navigation', 'theme', 'faq'],
      required: true,
    },
    entityId: { type: String, required: true, trim: true },
    versionNumber: { type: Number, required: true, min: 1 },
    snapshot: { type: Schema.Types.Mixed, required: true },
    changeSummary: { type: String, required: true, trim: true, maxlength: 300 },
    publishedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    publishedAt: { type: Date, required: true, default: Date.now },
  },
  {
    collection: 'cms_versions',
    timestamps: true,
  },
);

cmsVersionSchema.index({ entityType: 1, entityId: 1, versionNumber: -1 }, { unique: true });
cmsVersionSchema.index({ publishedAt: -1 });

export const CmsVersionModel: Model<CmsVersionAttrs> =
  (mongoose.models.CmsVersion as Model<CmsVersionAttrs>) ||
  mongoose.model<CmsVersionAttrs>('CmsVersion', cmsVersionSchema);
