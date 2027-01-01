import { z } from 'zod';
import {
  DOCUMENT_CATEGORIES,
  DOCUMENT_CHECKLIST_STATUSES,
  DOCUMENT_VISIBILITIES,
  INCOTERMS,
  SHIPMENT_STATUSES,
} from '@jd/shared';
import { objectIdSchema, paginationQuerySchema } from './common.js';

export const shipmentCreateSchema = z.object({
  orderId: objectIdSchema,
  portOfLoading: z.string().trim().min(2, 'Port of loading is required').max(120).optional(),
  destinationPort: z.string().trim().min(2, 'Destination port is required').max(120).optional(),
  destinationCountry: z.string().trim().max(100).optional(),
  incoterm: z.enum(INCOTERMS).optional(),
  shippingLine: z.string().trim().max(120).optional(),
  vesselName: z.string().trim().max(120).optional(),
  voyageNumber: z.string().trim().max(60).optional(),
  bookingReference: z.string().trim().max(80).optional(),
  containerType: z.string().trim().max(80).optional(),
  containerNumbers: z.array(z.string().trim().min(2).max(40)).max(50).default([]),
  sealNumbers: z.array(z.string().trim().min(2).max(40)).max(50).default([]),
  billOfLadingNumber: z.string().trim().max(80).optional(),
  trackingReference: z.string().trim().max(120).optional(),
  packagesCount: z.coerce.number().int().min(0).max(1_000_000).nullable().optional(),
  netWeightKg: z.coerce.number().min(0).max(100_000_000).nullable().optional(),
  grossWeightKg: z.coerce.number().min(0).max(100_000_000).nullable().optional(),
  commercialInvoiceNumber: z.string().trim().max(60).optional(),
  packingListNumber: z.string().trim().max(60).optional(),
  shippingInstructionsNotes: z.string().trim().max(2000).optional(),
  estimatedDeparture: z.string().datetime().nullable().optional(),
  estimatedArrival: z.string().datetime().nullable().optional(),
  initialMilestoneNote: z.string().trim().max(500).optional(),
});

export const shipmentUpdateSchema = shipmentCreateSchema
  .omit({ orderId: true, initialMilestoneNote: true })
  .partial()
  .extend({
    actualDeparture: z.string().datetime().nullable().optional(),
    actualArrival: z.string().datetime().nullable().optional(),
  });

export const shipmentStatusSchema = z.object({
  status: z.enum(SHIPMENT_STATUSES),
  location: z.string().trim().max(120).optional(),
  note: z.string().trim().max(600).optional(),
  notifyBuyer: z.boolean().default(true),
  syncOrderStatus: z.boolean().default(true),
});

export const shipmentMilestoneSchema = z.object({
  code: z.string().trim().min(2, 'Milestone code is required').max(60),
  title: z.string().trim().min(2, 'Milestone title is required').max(140),
  location: z.string().trim().max(120).optional(),
  timestamp: z.string().datetime().optional(),
  notes: z.string().trim().max(1000).optional(),
  notifyBuyer: z.boolean().default(true),
});

export const shipmentNoteSchema = z.object({
  note: z.string().trim().min(2, 'Internal note cannot be empty').max(2000),
});

export const shipmentChecklistItemUpdateSchema = z.object({
  status: z.enum(DOCUMENT_CHECKLIST_STATUSES),
  documentId: objectIdSchema.nullable().optional(),
  notes: z.string().trim().max(500).optional(),
  required: z.boolean().optional(),
});

export const exportChecklistTemplateItemSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2)
    .max(60)
    .regex(/^[a-z0-9_]+$/, 'Checklist code must be lowercase alphanumeric/underscore'),
  label: z.string().trim().min(2, 'Checklist label is required').max(160),
  category: z.enum(DOCUMENT_CATEGORIES),
  description: z.string().trim().max(300).optional(),
  required: z.boolean().default(true),
  enabled: z.boolean().default(true),
  buyerVisibleByDefault: z.boolean().default(true),
  sortOrder: z.coerce.number().int().min(0).max(500).default(10),
});

export const exportChecklistConfigUpdateSchema = z.object({
  items: z.array(exportChecklistTemplateItemSchema).min(1).max(30),
});

export const shipmentQuerySchema = paginationQuerySchema.extend({
  status: z.enum(['all', ...SHIPMENT_STATUSES]).default('all'),
  orderId: objectIdSchema.optional(),
  buyerId: objectIdSchema.optional(),
  port: z.string().trim().max(120).optional(),
});

export const exportDocumentUploadSchema = z.object({
  title: z.string().trim().min(2).max(200).optional(),
  category: z.enum(DOCUMENT_CATEGORIES).default('other'),
  visibility: z.enum(DOCUMENT_VISIBILITIES).default('admin_only'),
  orderId: objectIdSchema.nullable().optional(),
  shipmentId: objectIdSchema.nullable().optional(),
  buyerId: objectIdSchema.nullable().optional(),
  checklistItemCode: z.string().trim().max(60).optional(),
  checklistStatus: z.enum(DOCUMENT_CHECKLIST_STATUSES).default('submitted'),
});

export const documentChecklistUpdateSchema = z.object({
  checklistStatus: z.enum(DOCUMENT_CHECKLIST_STATUSES).optional(),
  visibility: z.enum(DOCUMENT_VISIBILITIES).optional(),
  title: z.string().trim().min(2).max(200).optional(),
});

export const documentQuerySchema = paginationQuerySchema.extend({
  category: z.enum(['all', ...DOCUMENT_CATEGORIES]).default('all'),
  visibility: z.enum(['all', ...DOCUMENT_VISIBILITIES]).default('all'),
  checklistStatus: z.enum(['all', ...DOCUMENT_CHECKLIST_STATUSES]).default('all'),
  orderId: objectIdSchema.optional(),
  shipmentId: objectIdSchema.optional(),
  buyerId: objectIdSchema.optional(),
});

export const shipmentPdfGenerateSchema = z.object({
  visibility: z.enum(DOCUMENT_VISIBILITIES).optional(),
  documentNumber: z.string().trim().max(60).optional(),
  consigneeName: z.string().trim().max(180).optional(),
  consigneeAddress: z.string().trim().max(500).optional(),
  notifyParty: z.string().trim().max(400).optional(),
  hsCode: z.string().trim().max(40).optional(),
  marksAndNumbers: z.string().trim().max(300).optional(),
  specialInstructions: z.string().trim().max(1200).optional(),
  packagesCount: z.coerce.number().int().min(1).max(1_000_000).optional(),
  netWeightKg: z.coerce.number().positive().max(100_000_000).optional(),
  grossWeightKg: z.coerce.number().positive().max(100_000_000).optional(),
});

export type ShipmentCreateInput = z.infer<typeof shipmentCreateSchema>;
export type ShipmentUpdateInput = z.infer<typeof shipmentUpdateSchema>;
export type ShipmentStatusInput = z.infer<typeof shipmentStatusSchema>;
export type ShipmentMilestoneInput = z.infer<typeof shipmentMilestoneSchema>;
export type ShipmentNoteInput = z.infer<typeof shipmentNoteSchema>;
export type ShipmentChecklistItemUpdateInput = z.infer<typeof shipmentChecklistItemUpdateSchema>;
export type ExportChecklistConfigUpdateInput = z.infer<typeof exportChecklistConfigUpdateSchema>;
export type ShipmentQueryInput = z.infer<typeof shipmentQuerySchema>;
export type ExportDocumentUploadInput = z.infer<typeof exportDocumentUploadSchema>;
export type DocumentChecklistUpdateInput = z.infer<typeof documentChecklistUpdateSchema>;
export type DocumentQueryInput = z.infer<typeof documentQuerySchema>;
export type ShipmentPdfGenerateInput = z.infer<typeof shipmentPdfGenerateSchema>;
