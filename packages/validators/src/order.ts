import { z } from 'zod';
import {
  CURRENCIES,
  DOCUMENT_CATEGORIES,
  DOCUMENT_VISIBILITIES,
  INCOTERMS,
  ORDER_STATUSES,
  PAYMENT_TYPES,
} from '@jd/shared';
import { objectIdSchema, paginationQuerySchema } from './common.js';
import { quotationOtherChargeSchema, quotationLineItemInputSchema } from './rfq-quotation.js';

export const orderCreateManualSchema = z.object({
  buyerId: objectIdSchema,
  enquiryId: objectIdSchema.nullable().optional(),
  rfqId: objectIdSchema.nullable().optional(),
  orderDate: z.string().datetime().optional(),
  expectedDeliveryDate: z.string().datetime().nullable().optional(),
  items: z
    .array(quotationLineItemInputSchema)
    .min(1, 'At least one order line item is required')
    .max(30),
  currency: z.enum(CURRENCIES).default('USD'),
  packagingCharges: z.coerce.number().min(0).default(0),
  freightCharges: z.coerce.number().min(0).default(0),
  insuranceCharges: z.coerce.number().min(0).default(0),
  otherCharges: z.array(quotationOtherChargeSchema).max(10).default([]),
  incoterm: z.enum(INCOTERMS).default('CIF'),
  portOfLoading: z.string().trim().min(2).max(120).default('Mundra Port, India'),
  destinationPort: z.string().trim().min(2, 'Destination port is required').max(120),
  destinationCountry: z.string().trim().min(2, 'Destination country is required').max(100),
  paymentTerms: z.string().trim().min(3, 'Payment terms are required').max(500),
  deliveryTerms: z.string().trim().max(1000).optional(),
  poReference: z.string().trim().max(120).optional(),
  proformaInvoiceRef: z.string().trim().max(120).optional(),
  invoiceReference: z.string().trim().max(120).optional(),
  initialStatus: z
    .enum(['draft', 'pending_confirmation', 'confirmed', 'advance_payment_pending'])
    .default('confirmed'),
  assignedTo: objectIdSchema.nullable().optional(),
  internalNote: z.string().trim().max(2000).optional(),
});

export const orderConvertFromQuotationSchema = z.object({
  poReference: z.string().trim().max(120).optional(),
  proformaInvoiceRef: z.string().trim().max(120).optional(),
  invoiceReference: z.string().trim().max(120).optional(),
  expectedDeliveryDate: z.string().datetime().nullable().optional(),
  deliveryTerms: z.string().trim().max(1000).optional(),
  initialStatus: z
    .enum(['pending_confirmation', 'confirmed', 'advance_payment_pending'])
    .default('confirmed'),
  assignedTo: objectIdSchema.nullable().optional(),
  internalNote: z.string().trim().max(2000).optional(),
});

export const orderUpdateSchema = z.object({
  expectedDeliveryDate: z.string().datetime().nullable().optional(),
  deliveryTerms: z.string().trim().max(1000).optional(),
  poReference: z.string().trim().max(120).optional(),
  proformaInvoiceRef: z.string().trim().max(120).optional(),
  invoiceReference: z.string().trim().max(120).optional(),
  destinationCountry: z.string().trim().min(2).max(100).optional(),
  destinationPort: z.string().trim().min(2).max(120).optional(),
  portOfLoading: z.string().trim().min(2).max(120).optional(),
});

export const orderStatusUpdateSchema = z.object({
  status: z.enum(ORDER_STATUSES),
  note: z.string().trim().max(500).optional(),
});

export const orderAssignSchema = z.object({
  assignedTo: objectIdSchema.nullable(),
  note: z.string().trim().max(500).optional(),
});

export const orderNoteSchema = z.object({
  note: z.string().trim().min(1, 'Note cannot be empty').max(2000),
});

export const orderPaymentRecordSchema = z
  .object({
    type: z.enum(PAYMENT_TYPES),
    amount: z.coerce.number().positive('Amount must be greater than 0'),
    paidAmount: z.coerce.number().min(0).default(0),
    invoiceNumber: z.string().trim().max(60).optional(),
    dueDate: z.string().datetime().nullable().optional(),
    paidAt: z.string().datetime().nullable().optional(),
    method: z.string().trim().max(80).optional(),
    reference: z.string().trim().max(120).optional(),
    verified: z.boolean().default(false),
    notes: z.string().trim().max(1000).optional(),
  })
  .refine((data) => data.paidAmount <= data.amount, {
    message: 'Paid amount cannot exceed invoice/payment amount',
    path: ['paidAmount'],
  })
  .refine((data) => !data.verified || data.paidAmount > 0, {
    message: 'Verified payment records must include a paid amount greater than 0',
    path: ['paidAmount'],
  });

export const orderDocumentUploadSchema = z.object({
  title: z.string().trim().min(2, 'Document title is required').max(200),
  category: z.enum(DOCUMENT_CATEGORIES).default('other'),
  visibility: z.enum(DOCUMENT_VISIBILITIES).default('buyer_authorized'),
});

export const orderQuerySchema = paginationQuerySchema.extend({
  status: z.union([z.enum(ORDER_STATUSES), z.literal('all')]).default('all'),
  paymentStatus: z
    .enum(['all', 'pending', 'partial', 'paid', 'overdue', 'cancelled'])
    .default('all'),
  buyerId: objectIdSchema.optional(),
  currency: z.union([z.enum(CURRENCIES), z.literal('all')]).default('all'),
  country: z.string().trim().max(100).optional(),
  product: z.string().trim().max(160).optional(),
  assignedTo: objectIdSchema.optional(),
  dateFrom: z.string().datetime().optional(),
  dateTo: z.string().datetime().optional(),
  sortBy: z.enum(['createdAt', 'orderDate', 'totalAmount', 'orderNumber']).default('createdAt'),
});

export const orderDashboardQuerySchema = z.object({
  dateFrom: z.string().datetime().optional(),
  dateTo: z.string().datetime().optional(),
  buyerId: objectIdSchema.optional(),
  product: z.string().trim().max(160).optional(),
  country: z.string().trim().max(100).optional(),
  currency: z.union([z.enum(CURRENCIES), z.literal('all')]).default('all'),
  status: z.union([z.enum(ORDER_STATUSES), z.literal('all')]).default('all'),
});

export type OrderCreateManualInput = z.infer<typeof orderCreateManualSchema>;
export type OrderConvertFromQuotationInput = z.infer<typeof orderConvertFromQuotationSchema>;
export type OrderUpdateInput = z.infer<typeof orderUpdateSchema>;
export type OrderStatusUpdateInput = z.infer<typeof orderStatusUpdateSchema>;
export type OrderAssignInput = z.infer<typeof orderAssignSchema>;
export type OrderNoteInput = z.infer<typeof orderNoteSchema>;
export type OrderPaymentRecordInput = z.infer<typeof orderPaymentRecordSchema>;
export type OrderQueryInput = z.infer<typeof orderQuerySchema>;
export type OrderDashboardQueryInput = z.infer<typeof orderDashboardQuerySchema>;
