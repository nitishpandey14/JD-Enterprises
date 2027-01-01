import { z } from 'zod';

export const objectIdSchema = z
  .string()
  .trim()
  .regex(/^[a-fA-F0-9]{24}$/, 'Invalid identifier format');

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(120).optional(),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
});

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email('Valid email address is required')
  .max(254);

export const phoneSchema = z
  .string()
  .trim()
  .min(6, 'Phone number is too short')
  .max(30, 'Phone number is too long')
  .regex(/^[+\d\s()-]+$/, 'Phone number contains invalid characters');
