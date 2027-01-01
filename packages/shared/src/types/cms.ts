import type { CmsPageStatus, CmsSectionTemplate, ProductStatus } from '../constants/domain.js';
import type { BusinessCredential } from '../utils/credentials.js';

export interface CmsNavItem {
  id: string;
  label: string;
  href: string;
  order: number;
  enabled: boolean;
  children?: Array<{ label: string; href: string }>;
}

export interface CmsHeroSlide {
  id: string;
  eyebrow: string;
  heading: string;
  description: string;
  desktopImageUrl: string;
  mobileImageUrl: string;
  primaryCtaLabel: string;
  primaryCtaHref: string;
  secondaryCtaLabel?: string;
  secondaryCtaHref?: string;
  enabled: boolean;
  order: number;
}

export interface CmsSiteSettingsData {
  header: {
    logoUrl: string | null;
    ctaLabel: string;
    ctaHref: string;
    showTopContactBar: boolean;
    theme: 'light' | 'navy';
  };
  footer: {
    companyDescription: string;
    copyrightText: string;
    theme: 'navy' | 'dark-slate';
    quickLinks: Array<{ label: string; href: string }>;
    productLinks: Array<{ label: string; href: string }>;
  };
  navigation: CmsNavItem[];
  heroSlider: CmsHeroSlide[];
  themeAndBranding: {
    officialLogoUrl: string | null;
    faviconUrl: string | null;
    primaryBlue: string;
    deepNavy: string;
    premiumGold: string;
    lightGold: string;
    background: string;
    typography: string;
    typographyPreset: 'corporate-sans' | 'editorial-clean';
    buttonVariant: 'solid-rounded' | 'sharp-enterprise';
  };
  contactAndSocial: {
    companyName: string;
    location: string;
    email: string;
    phone: string;
    businessHours: string;
    socialLinks: Array<{ platform: string; url: string; enabled: boolean }>;
  };
  companyCredentials: BusinessCredential[];
}

export interface CmsSectionBlockView {
  sectionId: string;
  template: CmsSectionTemplate;
  variant: string;
  enabled: boolean;
  order: number;
  backgroundStyle: 'white' | 'surface' | 'navy' | 'blue' | 'gold-tint';
  content: Record<string, unknown>;
}

export interface CmsPageMeta {
  title: string;
  pageHeading: string;
  subheading?: string;
  visibility: 'public' | 'private';
  seo: {
    title?: string;
    description?: string;
    ogImageAssetId?: string | null;
    ogImageUrl?: string;
  };
}

export interface PublicCmsPageView {
  id: string;
  slug: string;
  template: 'home' | 'standard' | 'product_hub' | 'legal' | 'contact';
  title: string;
  pageHeading: string;
  subheading?: string;
  sections: CmsSectionBlockView[];
  seo: {
    title?: string;
    description?: string;
    ogImageUrl?: string;
  };
  publishedAt: string | null;
}

export interface PublicFaqView {
  id: string;
  question: string;
  answer: string;
  category: string;
  sortOrder: number;
}

export interface PublicProductView {
  id: string;
  slug: string;
  sku?: string;
  category: {
    id: string;
    name: string;
    slug: string;
  } | null;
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
  seo?: {
    title?: string;
    description?: string;
  };
  publishedAt?: string | null;
  updatedAt?: string;
}

export interface CmsOverviewStats {
  totalPages: number;
  publishedPages: number;
  draftPages: number;
  archivedPages: number;
  unpublishedChangesCount: number;
  totalProducts: number;
  publishedProducts: number;
  totalFaqs: number;
  totalMediaAssets: number;
  recentVersionsCount: number;
  settingsStatus: 'draft' | 'published';
  settingsLastPublishedAt: string | null;
}

export type CmsPageStatusType = CmsPageStatus;
