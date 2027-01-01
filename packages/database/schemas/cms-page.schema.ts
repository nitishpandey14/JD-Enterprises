import mongoose, { Schema, type HydratedDocument, type Model, type Types } from 'mongoose';
import {
  CMS_PAGE_STATUSES,
  CMS_SECTION_TEMPLATES,
  type CmsPageMeta,
  type CmsPageStatus,
  type CmsSectionTemplate,
} from '@jd/shared';

export interface CmsSectionBlock {
  sectionId: string;
  template: CmsSectionTemplate;
  variant: string;
  enabled: boolean;
  order: number;
  backgroundStyle: 'white' | 'surface' | 'navy' | 'blue' | 'gold-tint';
  content: Record<string, unknown>;
}

export interface CmsPageAttrs {
  slug: string;
  title: string;
  pageHeading: string;
  subheading?: string;
  template: 'home' | 'standard' | 'product_hub' | 'legal' | 'contact';
  isSystemPage: boolean;
  draftMeta?: CmsPageMeta;
  publishedMeta?: CmsPageMeta | null;
  draftSections: CmsSectionBlock[];
  publishedSections: CmsSectionBlock[];
  status: CmsPageStatus;
  visibility: 'public' | 'private';
  scheduledPublishAt?: Date | null;
  seo: {
    title?: string;
    description?: string;
    ogImageAssetId?: Types.ObjectId | null;
    ogImageUrl?: string;
  };
  lastSavedAt?: Date | null;
  publishedAt?: Date | null;
  updatedBy?: Types.ObjectId | null;
}

export type CmsPageDocument = HydratedDocument<CmsPageAttrs>;

const sectionBlockSchema = new Schema<CmsSectionBlock>(
  {
    sectionId: { type: String, required: true, trim: true },
    template: { type: String, enum: CMS_SECTION_TEMPLATES, required: true },
    variant: { type: String, required: true, default: 'default', trim: true },
    enabled: { type: Boolean, required: true, default: true },
    order: { type: Number, required: true, default: 0 },
    backgroundStyle: {
      type: String,
      enum: ['white', 'surface', 'navy', 'blue', 'gold-tint'],
      default: 'white',
    },
    content: { type: Schema.Types.Mixed, default: {} },
  },
  { _id: false },
);

const cmsPageSchema = new Schema<CmsPageAttrs>(
  {
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      match: /^[a-z0-9-/]+$/,
    },
    title: { type: String, required: true, trim: true, maxlength: 140 },
    pageHeading: { type: String, required: true, trim: true, maxlength: 220 },
    subheading: { type: String, trim: true, maxlength: 500 },
    template: {
      type: String,
      enum: ['home', 'standard', 'product_hub', 'legal', 'contact'],
      required: true,
      default: 'standard',
    },
    isSystemPage: { type: Boolean, required: true, default: false },
    draftMeta: { type: Schema.Types.Mixed, default: undefined },
    publishedMeta: { type: Schema.Types.Mixed, default: null },
    draftSections: { type: [sectionBlockSchema], default: [] },
    publishedSections: { type: [sectionBlockSchema], default: [] },
    status: { type: String, enum: CMS_PAGE_STATUSES, required: true, default: 'draft' },
    visibility: { type: String, enum: ['public', 'private'], required: true, default: 'public' },
    scheduledPublishAt: { type: Date, default: null },
    seo: {
      title: { type: String, trim: true, maxlength: 120 },
      description: { type: String, trim: true, maxlength: 320 },
      ogImageAssetId: { type: Schema.Types.ObjectId, ref: 'MediaAsset', default: null },
      ogImageUrl: { type: String, trim: true },
    },
    lastSavedAt: { type: Date, default: Date.now },
    publishedAt: { type: Date, default: null },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  {
    collection: 'cms_pages',
    timestamps: true,
  },
);

cmsPageSchema.index({ status: 1, visibility: 1 });
cmsPageSchema.index({ scheduledPublishAt: 1 }, { sparse: true });

export const CmsPageModel: Model<CmsPageAttrs> =
  (mongoose.models.CmsPage as Model<CmsPageAttrs>) ||
  mongoose.model<CmsPageAttrs>('CmsPage', cmsPageSchema);
