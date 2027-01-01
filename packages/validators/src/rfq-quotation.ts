import { z } from 'zod';
import {
  CURRENCIES,
  INCOTERMS,
  QUOTATION_STATUSES,
  RFQ_STATUSES,
} from '@jd/shared';
import { objectIdSchema, paginationQuerySchema } from './common.js';

export const rfqLineItemSchema = z.object({
  productId: objectIdSchema.nullable().optional(),
  productName: z.string().trim().min(2, 'Product name is required').max(160),
  grade: z.string().trim().min(1, 'Grade / variety is required').max(120),
  specifications: z.string().trim().max(500).optional(),
  quantity: z.coerce.number().positive('Quantity must be greater than 0').max(1_000_000),
  unit: z.string().trim().min(1, 'Unit is required').max(40).default('MT'),
  packagingRequirement: z.string().trim().max(160).optional(),
});

export const rfqCreateSchema = z.object({
  buyerId: objectIdSchema.optional(),
  enquiryId: objectIdSchema.nullable().optional(),
  submitImmediately: z.boolean().default(true),
  items: z
    .array(rfqLineItemSchema)
    .min(1, 'Select at least one commodity item')
    .max(25),
  destinationCountry: z.string().trim().min(2, 'Destination country is required').max(100),
  destinationPort: z.string().trim().min(2, 'Destination port is required').max(120),
  preferredDeliveryDate: z.string().datetime().nullable().optional(),
  incoterm: z.enum(INCOTERMS).default('CIF'),
  paymentPreferences: z.string().trim().max(300).optional(),
  buyerNotes: z.string().trim().max(2500).optional(),
  attachmentIds: z.array(objectIdSchema).max(10).optional(),
  assignedTo: objectIdSchema.nullable().optional(),
});

export const rfqUpdateSchema = z.object({
  items: z.array(rfqLineItemSchema).min(1).max(25).optional(),
  destinationCountry: z.string().trim().min(2).max(100).optional(),
  destinationPort: z.string().trim().min(2).max(120).optional(),
  preferredDeliveryDate: z.string().datetime().nullable().optional(),
  incoterm: z.enum(INCOTERMS).optional(),
  paymentPreferences: z.string().trim().max(300).optional(),
  buyerNotes: z.string().trim().max(2500).optional(),
  status: z.enum(RFQ_STATUSES).optional(),
});

export const rfqConvertFromEnquirySchema = z.object({
  buyerId: objectIdSchema.optional(),
  items: z.array(rfqLineItemSchema).min(1).max(25).optional(),
  destinationCountry: z.string().trim().min(2).max(100).optional(),
  destinationPort: z.string().trim().min(2).max(120).optional(),
  preferredDeliveryDate: z.string().datetime().nullable().optional(),
  incoterm: z.enum(INCOTERMS).optional(),
  paymentPreferences: z.string().trim().max(300).optional(),
  assignedTo: objectIdSchema.nullable().optional(),
  submitImmediately: z.boolean().default(true),
});

export const rfqStatusUpdateSchema = z.object({
  status: z.enum(RFQ_STATUSES),
  note: z.string().trim().max(500).optional(),
});

export const rfqAssignSchema = z.object({
  assignedTo: objectIdSchema.nullable(),
  note: z.string().trim().max(500).optional(),
});

export const rfqCommentSchema = z.object({
  comment: z.string().trim().min(2, 'Comment cannot be empty').max(2000),
  isBuyerVisible: z.boolean().default(false),
});

export const rfqQuerySchema = paginationQuerySchema.extend({
  status: z.enum(['all', ...RFQ_STATUSES]).default('all'),
  buyerId: objectIdSchema.optional(),
  country: z.string().trim().max(100).optional(),
  product: z.string().trim().max(120).optional(),
  dateFrom: z.string().datetime().optional(),
  dateTo: z.string().datetime().optional(),
});

export const quotationLineItemInputSchema = z.object({
  productId: objectIdSchema.nullable().optional(),
  productName: z.string().trim().min(2, 'Product name is required').max(160),
  grade: z.string().trim().min(1, 'Grade is required').max(120),
  specifications: z.string().trim().max(500).optional(),
  packaging: z.string().trim().min(1, 'Packaging is required').max(160),
  quantity: z.coerce.number().positive('Quantity must be greater than 0').max(1_000_000),
  unit: z.string().trim().min(1, 'Unit is required').max(40).default('MT'),
  unitPrice: z.coerce.number().min(0, 'Unit price cannot be negative').max(10_000_000),
});

export const quotationOtherChargeSchema = z.object({
  label: z.string().trim().min(1, 'Charge label is required').max(120),
  amount: z.coerce.number().min(0, 'Charge amount cannot be negative').max(10_000_000),
});

export const quotationPayloadSchema = z.object({
  buyerId: objectIdSchema,
  enquiryId: objectIdSchema.nullable().optional(),
  rfqId: objectIdSchema.nullable().optional(),
  items: z
    .array(quotationLineItemInputSchema)
    .min(1, 'At least one line item is required')
    .max(30),
  currency: z.enum(CURRENCIES).default('USD'),
  packagingCharges: z.coerce.number().min(0).max(10_000_000).default(0),
  freightCharges: z.coerce.number().min(0).max(10_000_000).default(0),
  insuranceCharges: z.coerce.number().min(0).max(10_000_000).default(0),
  otherCharges: z.array(quotationOtherChargeSchema).max(15).default([]),
  incoterm: z.enum(INCOTERMS).default('CIF'),
  portOfLoading: z.string().trim().min(2, 'Port of loading is required').max(120),
  destinationPort: z.string().trim().min(2, 'Destination port is required').max(120),
  paymentTerms: z.string().trim().min(3, 'Payment terms are required').max(400),
  validUntil: z.string().datetime('Valid quotation expiry date is required'),
  notes: z.string().trim().max(2500).optional(),
  termsAndConditions: z.string().trim().max(4000).optional(),
  internalNotes: z.string().trim().max(2000).optional(),
});

export const quotationUpdateDraftSchema = quotationPayloadSchema.omit({ buyerId: true }).partial();

export const quotationReviseSchema = quotationPayloadSchema
  .omit({ buyerId: true, enquiryId: true, rfqId: true })
  .partial()
  .extend({
    revisionNote: z
      .string()
      .trim()
      .min(3, 'Revision note explaining the change is required')
      .max(600),
  });

export const quotationSendSchema = z.object({
  messageToBuyer: z.string().trim().max(1000).optional(),
});

export const quotationQuerySchema = paginationQuerySchema.extend({
  status: z.enum(['all', ...QUOTATION_STATUSES]).default('all'),
  buyerId: objectIdSchema.optional(),
  currency: z.enum(['all', ...CURRENCIES]).default('all'),
  country: z.string().trim().max(100).optional(),
  product: z.string().trim().max(120).optional(),
  dateFrom: z.string().datetime().optional(),
  dateTo: z.string().datetime().optional(),
});

export const quotationDashboardQuerySchema = z.object({
  dateFrom: z.string().datetime().optional(),
  dateTo: z.string().datetime().optional(),
  buyerId: objectIdSchema.optional(),
  product: z.string().trim().max(120).optional(),
  country: z.string().trim().max(100).optional(),
  currency: z.enum(['all', ...CURRENCIES]).default('all'),
  status: z.enum(['all', ...QUOTATION_STATUSES]).default('all'),
});

export const buyerQuotationResponseSchema = z
  .object({
    action: z.enum(['accepted', 'rejected', 'clarification_requested']),
    note: z.string().trim().max(1500).optional(),
  })
  .superRefine((data, ctx) => {
    if (
      (data.action === 'rejected' || data.action === 'clarification_requested') &&
      (!data.note || data.note.trim().length < 5)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['note'],
        message:
          data.action === 'rejected'
            ? 'Please enter the rejection reason (at least 5 characters)'
            : 'Please enter your clarification question (at least 5 characters)',
      });
    }
  });

export type RfqLineItemInput = z.infer<typeof rfqLineItemSchema>;
export type RfqCreateInput = z.infer<typeof rfqCreateSchema>;
export type RfqUpdateInput = z.infer<typeof rfqUpdateSchema>;
export type RfqConvertFromEnquiryInput = z.infer<typeof rfqConvertFromEnquirySchema>;
export type RfqStatusUpdateInput = z.infer<typeof rfqStatusUpdateSchema>;
export type RfqAssignInput = z.infer<typeof rfqAssignSchema>;
export type RfqCommentInput = z.infer<typeof rfqCommentSchema>;
export type RfqQueryInput = z.infer<typeof rfqQuerySchema>;

export type QuotationLineItemInput = z.infer<typeof quotationLineItemInputSchema>;
export type QuotationPayloadInput = z.infer<typeof quotationPayloadSchema>;
export type QuotationUpdateDraftInput = z.infer<typeof quotationUpdateDraftSchema>;
export type QuotationReviseInput = z.infer<typeof quotationReviseSchema>;
export type QuotationSendInput = z.infer<typeof quotationSendSchema>;
export type QuotationQueryInput = z.infer<typeof quotationQuerySchema>;
export type QuotationDashboardQueryInput = z.infer<typeof quotationDashboardQuerySchema>;
export type BuyerQuotationResponseInput = z.infer<typeof buyerQuotationResponseSchema>;
