import { z } from 'zod';
import { CMS_SECTION_TEMPLATES } from '@jd/shared';
import { objectIdSchema } from './common.js';

export const businessCredentialSchema = z.object({
  key: z.string().trim().min(2).max(60),
  label: z.string().trim().min(2).max(120),
  value: z.string().trim().max(160).default(''),
  verified: z.boolean().default(false),
  verifiedAt: z.string().datetime().nullable().optional(),
  evidenceDocumentId: z.string().trim().nullable().optional(),
});

export const cmsSectionBlockSchema = z.object({
  sectionId: z.string().trim().min(2).max(80),
  template: z.enum(CMS_SECTION_TEMPLATES),
  variant: z.string().trim().min(1).max(60).default('default'),
  enabled: z.boolean().default(true),
  order: z.coerce.number().int().min(0),
  backgroundStyle: z.enum(['white', 'surface', 'navy', 'blue', 'gold-tint']).default('white'),
  content: z.record(z.unknown()).default({}),
});

export const cmsSeoSchema = z.object({
  title: z.string().trim().max(120).optional(),
  description: z.string().trim().max(320).optional(),
  ogImageAssetId: objectIdSchema.nullable().optional(),
  ogImageUrl: z.string().trim().max(500).optional(),
});

export const cmsPageCreateSchema = z.object({
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9-]+(?:\/[a-z0-9-]+)*$/, 'Slug must be clean URL path characters (e.g. certifications or trade/terms)'),
  title: z.string().trim().min(2).max(140),
  pageHeading: z.string().trim().min(2).max(220),
  subheading: z.string().trim().max(500).optional(),
  template: z.enum(['home', 'standard', 'product_hub', 'legal', 'contact']).default('standard'),
  visibility: z.enum(['public', 'private']).default('public'),
  sections: z.array(cmsSectionBlockSchema).default([]),
  seo: cmsSeoSchema.default({}),
});

export const cmsPageDraftUpdateSchema = z.object({
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9-]+(?:\/[a-z0-9-]+)*$/)
    .optional(),
  title: z.string().trim().min(2).max(140).optional(),
  pageHeading: z.string().trim().min(2).max(220).optional(),
  subheading: z.string().trim().max(500).optional(),
  visibility: z.enum(['public', 'private']).optional(),
  scheduledPublishAt: z.string().datetime().nullable().optional(),
  sections: z.array(cmsSectionBlockSchema).optional(),
  seo: cmsSeoSchema.optional(),
});

export const cmsPublishBodySchema = z.object({
  changeSummary: z.string().trim().min(2).max(300).default('Published CMS update'),
});

export const cmsNavItemSchema = z.object({
  id: z.string().trim().min(1).max(60),
  label: z.string().trim().min(1).max(80),
  href: z.string().trim().min(1).max(240),
  order: z.coerce.number().int().min(0),
  enabled: z.boolean().default(true),
  children: z
    .array(
      z.object({
        label: z.string().trim().min(1).max(80),
        href: z.string().trim().min(1).max(240),
      }),
    )
    .optional(),
});

export const cmsHeroSlideSchema = z.object({
  id: z.string().trim().min(1).max(60),
  eyebrow: z.string().trim().max(160),
  heading: z.string().trim().min(2).max(220),
  description: z.string().trim().max(600),
  desktopImageUrl: z.string().trim().min(1).max(500),
  mobileImageUrl: z.string().trim().min(1).max(500),
  primaryCtaLabel: z.string().trim().min(1).max(80),
  primaryCtaHref: z.string().trim().min(1).max(240),
  secondaryCtaLabel: z.string().trim().max(80).optional(),
  secondaryCtaHref: z.string().trim().max(240).optional(),
  enabled: z.boolean().default(true),
  order: z.coerce.number().int().min(0),
});

const hexColorSchema = z.string().trim().regex(/^#[0-9A-Fa-f]{6}$/, 'Invalid hex color');

export const cmsSiteSettingsDraftUpdateSchema = z.object({
  header: z
    .object({
      logoUrl: z.string().trim().max(500).nullable(),
      ctaLabel: z.string().trim().min(1).max(80),
      ctaHref: z.string().trim().min(1).max(240),
      showTopContactBar: z.boolean(),
      theme: z.enum(['light', 'navy']),
    })
    .optional(),
  footer: z
    .object({
      companyDescription: z.string().trim().min(5).max(600),
      copyrightText: z.string().trim().min(2).max(240),
      theme: z.enum(['navy', 'dark-slate']),
      quickLinks: z.array(z.object({ label: z.string().trim().min(1), href: z.string().trim().min(1) })),
      productLinks: z.array(z.object({ label: z.string().trim().min(1), href: z.string().trim().min(1) })),
    })
    .optional(),
  navigation: z.array(cmsNavItemSchema).optional(),
  heroSlider: z.array(cmsHeroSlideSchema).optional(),
  themeAndBranding: z
    .object({
      officialLogoUrl: z.string().trim().max(500).nullable(),
      faviconUrl: z.string().trim().max(500).nullable(),
      primaryBlue: hexColorSchema,
      deepNavy: hexColorSchema,
      premiumGold: hexColorSchema,
      lightGold: hexColorSchema,
      background: hexColorSchema,
      typography: hexColorSchema,
      typographyPreset: z.enum(['corporate-sans', 'editorial-clean']),
      buttonVariant: z.enum(['solid-rounded', 'sharp-enterprise']),
    })
    .optional(),
  contactAndSocial: z
    .object({
      companyName: z.string().trim().min(2).max(160),
      location: z.string().trim().min(2).max(240),
      email: z.string().trim().email(),
      phone: z.string().trim().min(6).max(40),
      businessHours: z.string().trim().min(3).max(160),
      socialLinks: z.array(
        z.object({
          platform: z.string().trim().min(1).max(60),
          url: z.string().trim().min(1).max(300),
          enabled: z.boolean(),
        }),
      ),
    })
    .optional(),
  companyCredentials: z.array(businessCredentialSchema).optional(),
});

export const cmsFaqUpsertSchema = z.object({
  question: z.string().trim().min(5).max(300),
  answer: z.string().trim().min(5).max(3000),
  category: z.string().trim().min(2).max(80).default('General'),
  sortOrder: z.coerce.number().int().min(0).default(0),
  isPublished: z.boolean().default(false),
});

export const mediaAssetUpdateSchema = z.object({
  title: z.string().trim().min(1).max(180).optional(),
  altText: z.string().trim().min(1).max(240).optional(),
  folder: z.string().trim().min(1).max(80).optional(),
  tags: z.array(z.string().trim().min(1).max(40)).optional(),
});

export type BusinessCredentialInput = z.infer<typeof businessCredentialSchema>;
export type CmsPageCreateInput = z.infer<typeof cmsPageCreateSchema>;
export type CmsPageDraftUpdateInput = z.infer<typeof cmsPageDraftUpdateSchema>;
export type CmsSiteSettingsDraftUpdateInput = z.infer<typeof cmsSiteSettingsDraftUpdateSchema>;
export type CmsFaqUpsertInput = z.infer<typeof cmsFaqUpsertSchema>;
