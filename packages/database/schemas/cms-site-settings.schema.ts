import mongoose, { Schema, type HydratedDocument, type Model, type Types } from 'mongoose';
import type { CmsSiteSettingsData } from '@jd/shared';

export type CmsSiteSettingsPayload = CmsSiteSettingsData;

export interface CmsSiteSettingsAttrs {
  key: string;
  draftData: CmsSiteSettingsPayload;
  publishedData: CmsSiteSettingsPayload;
  status: 'draft' | 'published';
  publishedAt?: Date | null;
  updatedBy?: Types.ObjectId | null;
}

export type CmsSiteSettingsDocument = HydratedDocument<CmsSiteSettingsAttrs>;

const cmsSiteSettingsSchema = new Schema<CmsSiteSettingsAttrs>(
  {
    key: { type: String, required: true, unique: true, default: 'global', trim: true },
    draftData: { type: Schema.Types.Mixed, required: true },
    publishedData: { type: Schema.Types.Mixed, required: true },
    status: { type: String, enum: ['draft', 'published'], required: true, default: 'published' },
    publishedAt: { type: Date, default: null },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  {
    collection: 'cms_site_settings',
    timestamps: true,
  },
);

export const CmsSiteSettingsModel: Model<CmsSiteSettingsAttrs> =
  (mongoose.models.CmsSiteSettings as Model<CmsSiteSettingsAttrs>) ||
  mongoose.model<CmsSiteSettingsAttrs>('CmsSiteSettings', cmsSiteSettingsSchema);
