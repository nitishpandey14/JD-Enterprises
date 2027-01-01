import mongoose, { Schema, type HydratedDocument, type Model, type Types } from 'mongoose';

export interface MediaUsageRef {
  entityType: 'page' | 'product' | 'site_settings' | 'seo';
  entityId: string;
  label: string;
}

export interface MediaAssetAttrs {
  title: string;
  folder: string;
  tags: string[];
  altText: string;
  storageDriver: 'r2' | 'local';
  storageKey: string;
  publicUrl: string;
  mimeType: string;
  sizeBytes: number;
  width?: number | null;
  height?: number | null;
  usageReferences: MediaUsageRef[];
  uploadedBy?: Types.ObjectId | null;
}

export type MediaAssetDocument = HydratedDocument<MediaAssetAttrs>;

const mediaAssetSchema = new Schema<MediaAssetAttrs>(
  {
    title: { type: String, required: true, trim: true, maxlength: 180 },
    folder: { type: String, required: true, trim: true, default: 'general', maxlength: 80 },
    tags: { type: [String], default: [] },
    altText: { type: String, required: true, trim: true, maxlength: 240 },
    storageDriver: { type: String, enum: ['r2', 'local'], required: true, default: 'local' },
    storageKey: { type: String, required: true, unique: true, trim: true },
    publicUrl: { type: String, required: true, trim: true },
    mimeType: { type: String, required: true, trim: true, maxlength: 120 },
    sizeBytes: { type: Number, required: true, min: 1 },
    width: { type: Number, default: null },
    height: { type: Number, default: null },
    usageReferences: {
      type: [
        {
          entityType: {
            type: String,
            enum: ['page', 'product', 'site_settings', 'seo'],
            required: true,
          },
          entityId: { type: String, required: true },
          label: { type: String, required: true },
        },
      ],
      default: [],
    },
    uploadedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  {
    collection: 'media_assets',
    timestamps: true,
  },
);

mediaAssetSchema.index({ folder: 1, createdAt: -1 });
mediaAssetSchema.index({ tags: 1 });
mediaAssetSchema.index({ title: 'text', altText: 'text' });

export const MediaAssetModel: Model<MediaAssetAttrs> =
  (mongoose.models.MediaAsset as Model<MediaAssetAttrs>) ||
  mongoose.model<MediaAssetAttrs>('MediaAsset', mediaAssetSchema);
