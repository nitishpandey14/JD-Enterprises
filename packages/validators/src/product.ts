import { z } from 'zod';
import { PRODUCT_STATUSES } from '@jd/shared';
import { objectIdSchema, paginationQuerySchema } from './common.js';

export const productSpecSchema = z.object({
  key: z.string().trim().min(1).max(80),
  value: z.string().trim().min(1).max(160),
  unit: z.string().trim().max(40).optional(),
});

export const productVarietySchema = z.object({
  name: z.string().trim().min(1).max(140),
  grade: z.string().trim().min(1).max(120),
  grainLength: z.string().trim().max(80).optional(),
  moistureMax: z.string().trim().min(1).max(60),
  brokenMax: z.string().trim().max(60).optional(),
  proteinMin: z.string().trim().max(60).optional(),
  notes: z.string().trim().max(500).optional(),
});

export const productImageSchema = z.object({
  mediaAssetId: objectIdSchema.nullable().optional(),
  url: z.string().trim().min(1).max(500),
  alt: z.string().trim().min(1).max(240),
  isPrimary: z.boolean().default(false),
});

export const productUpsertSchema = z.object({
  name: z.string().trim().min(2).max(160),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9-]+$/, 'Slug must contain lowercase letters, numbers, and hyphens'),
  sku: z.string().trim().toUpperCase().max(60).optional(),
  categorySlug: z.string().trim().min(2).max(60),
  tagline: z.string().trim().max(240).optional(),
  shortDescription: z.string().trim().min(10).max(500),
  description: z.string().trim().min(20).max(8000),
  origin: z.string().trim().min(2).max(160),
  hsCodeNote: z.string().trim().max(200).optional(),
  grades: z.array(z.string().trim().min(1).max(120)).min(1),
  varieties: z.array(productVarietySchema).default([]),
  specifications: z.array(productSpecSchema).default([]),
  packagingOptions: z.array(z.string().trim().min(1).max(160)).default([]),
  moq: z.object({
    quantity: z.coerce.number().positive(),
    unit: z.string().trim().min(1).max(40),
    containerNote: z.string().trim().max(200).optional(),
  }),
  images: z.array(productImageSchema).default([]),
  status: z.enum(PRODUCT_STATUSES).default('draft'),
  visibility: z.enum(['public', 'private']).default('public'),
  featured: z.boolean().default(false),
  seo: z
    .object({
      title: z.string().trim().max(120).optional(),
      description: z.string().trim().max(320).optional(),
    })
    .optional(),
});

export const productUpdateSchema = productUpsertSchema.partial();

export const productAdminQuerySchema = paginationQuerySchema.extend({
  status: z.enum(['all', ...PRODUCT_STATUSES]).default('all'),
  category: z.string().trim().max(60).optional(),
  featured: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => (v === undefined ? undefined : v === 'true')),
});

export const categoryUpsertSchema = z.object({
  name: z.string().trim().min(2).max(100),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9-]+$/),
  description: z.string().trim().max(500).default(''),
  isActive: z.boolean().default(true),
  sortOrder: z.coerce.number().int().default(0),
});

export type ProductUpsertInput = z.infer<typeof productUpsertSchema>;
export type ProductUpdateInput = z.infer<typeof productUpdateSchema>;
export type CategoryUpsertInput = z.infer<typeof categoryUpsertSchema>;
