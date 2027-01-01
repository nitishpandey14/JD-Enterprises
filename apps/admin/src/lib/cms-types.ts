import type {
  CmsOverviewStats,
  CmsPageMeta,
  CmsPageStatus,
  CmsSectionBlockView,
  CmsSiteSettingsData,
  ProductStatus,
} from '@jd/shared';

export interface AdminCmsPageDto {
  id: string;
  slug: string;
  title: string;
  pageHeading: string;
  subheading?: string;
  template: 'home' | 'standard' | 'product_hub' | 'legal' | 'contact';
  isSystemPage: boolean;
  draftMeta: CmsPageMeta;
  publishedMeta: CmsPageMeta | null;
  draftSections: CmsSectionBlockView[];
  publishedSections: CmsSectionBlockView[];
  status: CmsPageStatus;
  visibility: 'public' | 'private';
  scheduledPublishAt: string | null;
  seo: {
    title?: string;
    description?: string;
    ogImageAssetId?: string | null;
    ogImageUrl?: string;
  };
  hasUnpublishedChanges: boolean;
  lastSavedAt: string | null;
  publishedAt: string | null;
  updatedAt: string | null;
  updatedBy: { id: string; email: string; fullName: string } | null;
}

export interface AdminSiteSettingsDto {
  id: string;
  key: string;
  draftData: CmsSiteSettingsData;
  publishedData: CmsSiteSettingsData;
  status: 'draft' | 'published';
  hasUnpublishedChanges: boolean;
  publishedAt: string | null;
  updatedAt: string | null;
  updatedBy: { id: string; email: string; fullName: string } | null;
  defaultThemeAndBranding: CmsSiteSettingsData['themeAndBranding'];
}

export interface AdminMediaAssetDto {
  id: string;
  title: string;
  folder: string;
  tags: string[];
  altText: string;
  storageDriver: 'local' | 'r2';
  storageKey: string;
  publicUrl: string;
  mimeType: string;
  sizeBytes: number;
  width?: number;
  height?: number;
  usageReferences: Array<{
    entityType: 'page' | 'product' | 'site_settings' | 'seo';
    entityId: string;
    label: string;
  }>;
  uploadedBy: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface AdminCategoryDto {
  id: string;
  name: string;
  slug: string;
  description: string;
  isActive: boolean;
  sortOrder: number;
}

export interface AdminProductDto {
  id: string;
  slug: string;
  sku?: string;
  category: { id: string; name: string; slug: string } | null;
  categoryId: string;
  name: string;
  tagline?: string;
  shortDescription: string;
  description: string;
  origin: string;
  hsCodeNote?: string;
  grades: string[];
  varieties: Array<{
    name: string;
    grade: string;
    grainLength?: string;
    moistureMax: string;
    brokenMax?: string;
    proteinMin?: string;
    notes?: string;
  }>;
  specifications: Array<{ key: string; value: string; unit?: string }>;
  packagingOptions: string[];
  moq: {
    quantity: number;
    unit: string;
    containerNote?: string;
  };
  images: Array<{
    mediaAssetId?: string | null;
    url: string;
    alt: string;
    isPrimary: boolean;
  }>;
  status: ProductStatus;
  visibility: 'public' | 'private';
  featured: boolean;
  seo: { title?: string; description?: string };
  publishedAt: string | null;
  archivedAt: string | null;
  updatedAt: string | null;
  createdAt: string | null;
}

export interface AdminFaqDto {
  id: string;
  question: string;
  answer: string;
  category: string;
  sortOrder: number;
  isPublished: boolean;
  updatedAt?: string | null;
}

export interface AdminCmsVersionDto {
  id: string;
  entityType: 'page' | 'site_settings' | 'navigation' | 'theme' | 'faq';
  entityId: string;
  versionNumber: number;
  changeSummary: string;
  snapshot: Record<string, unknown>;
  publishedAt: string;
  publishedBy: { id: string; email: string; fullName: string } | null;
}

export interface AdminCmsOverviewResponse {
  stats: CmsOverviewStats;
  pendingItems: Array<{
    type: 'page' | 'site_settings';
    id: string;
    label: string;
    updatedAt: string | null;
  }>;
}
