import { z } from 'zod';
import {
  CURRENCIES,
  DOCUMENT_CATEGORIES,
  PAYMENT_TYPES,
  PROCUREMENT_REQUEST_STATUSES,
  PURCHASE_ORDER_STATUSES,
  QC_RESULTS,
  SUPPLIER_BUSINESS_TYPES,
  SUPPLIER_QUOTATION_STATUSES,
  SUPPLIER_VERIFIED_STATUSES,
} from '@jd/shared';
import { objectIdSchema, paginationQuerySchema } from './common.js';
import { quotationLineItemInputSchema, quotationOtherChargeSchema } from './rfq-quotation.js';

export const supplierContactSchema = z.object({
  name: z.string().trim().min(2, 'Contact name is required').max(120),
  role: z.string().trim().max(100).optional(),
  email: z.string().trim().email().max(254).optional().or(z.literal('')),
  phone: z.string().trim().min(5, 'Contact phone is required').max(40),
  isPrimary: z.boolean().default(false),
});

export const supplierCreateSchema = z.object({
  companyName: z.string().trim().min(2, 'Supplier company name is required').max(180),
  businessType: z.enum(SUPPLIER_BUSINESS_TYPES).default('mill'),
  location: z.string().trim().min(2, 'City / location is required').max(120),
  state: z.string().trim().min(2, 'State / province is required').max(100),
  country: z.string().trim().min(2).max(100).default('India'),
  region: z.string().trim().max(100).optional(),
  address: z.string().trim().max(400).optional(),
  email: z.string().trim().email().max(254).optional().or(z.literal('')),
  phone: z.string().trim().max(40).optional(),
  website: z.string().trim().max(240).optional(),
  productCategories: z.array(z.enum(['rice', 'soybean', 'other'])).min(1).default(['rice']),
  productsSupplied: z.array(z.string().trim().min(1).max(120)).default([]),
  contacts: z.array(supplierContactSchema).max(10).default([]),
  isActive: z.boolean().default(true),
  notes: z.string().trim().max(2000).optional(),
});

export const supplierUpdateSchema = supplierCreateSchema.partial();

export const supplierVerificationSchema = z.object({
  verifiedStatus: z.enum(SUPPLIER_VERIFIED_STATUSES),
  note: z.string().trim().max(600).optional(),
});

export const supplierNoteSchema = z.object({
  note: z.string().trim().min(1, 'Note cannot be empty').max(2000),
});

export const supplierQuerySchema = paginationQuerySchema.extend({
  verifiedStatus: z.enum(['all', ...SUPPLIER_VERIFIED_STATUSES]).default('all'),
  category: z.enum(['all', 'rice', 'soybean', 'other']).default('all'),
  active: z.enum(['all', 'true', 'false']).default('all'),
});

export const supplierProductCreateSchema = z.object({
  productId: objectIdSchema.nullable().optional(),
  category: z.enum(['rice', 'soybean', 'other']).default('rice'),
  productName: z.string().trim().min(2, 'Product name is required').max(160),
  grade: z.string().trim().min(1, 'Grade is required').max(120),
  specifications: z.string().trim().max(600).optional(),
  availableQuantity: z.coerce.number().min(0).max(10_000_000),
  unit: z.string().trim().min(1).max(40).default('MT'),
  packaging: z.string().trim().min(1, 'Packaging is required').max(160),
  origin: z.string().trim().min(2, 'Origin is required').max(120),
  indicativePrice: z.coerce.number().min(0).max(10_000_000),
  currency: z.enum(CURRENCIES).default('INR'),
  availableFrom: z.string().datetime().nullable().optional(),
  availableUntil: z.string().datetime().nullable().optional(),
  qualityDocumentIds: z.array(objectIdSchema).max(10).default([]),
  isActive: z.boolean().default(true),
});

export const supplierProductUpdateSchema = supplierProductCreateSchema.partial();

export const procurementLineItemSchema = z.object({
  productId: objectIdSchema.nullable().optional(),
  productName: z.string().trim().min(2, 'Product name is required').max(160),
  grade: z.string().trim().min(1, 'Grade is required').max(120),
  specifications: z.string().trim().max(500).optional(),
  quantity: z.coerce.number().positive('Quantity must be greater than 0'),
  unit: z.string().trim().min(1).max(40).default('MT'),
  packagingRequirement: z.string().trim().max(160).optional(),
});

export const procurementRequestCreateSchema = z.object({
  orderId: objectIdSchema.nullable().optional(),
  preferredSupplierIds: z.array(objectIdSchema).max(15).default([]),
  selectedSupplierId: objectIdSchema.nullable().optional(),
  items: z.array(procurementLineItemSchema).min(1).max(25),
  requiredDate: z.string().datetime().nullable().optional(),
  notes: z.string().trim().max(2000).optional(),
  submitImmediately: z.boolean().default(true),
});

export const procurementRequestApproveSchema = z.object({
  decision: z.enum(['approved', 'rejected']),
  selectedSupplierId: objectIdSchema.nullable().optional(),
  note: z.string().trim().max(600).optional(),
});

export const procurementRequestQuerySchema = paginationQuerySchema.extend({
  status: z.enum(['all', ...PROCUREMENT_REQUEST_STATUSES]).default('all'),
  orderId: objectIdSchema.optional(),
});

export const supplierQuotationCreateSchema = z.object({
  procurementRequestId: objectIdSchema.nullable().optional(),
  supplierId: objectIdSchema,
  items: z.array(quotationLineItemInputSchema).min(1).max(30),
  packagingCharges: z.coerce.number().min(0).default(0),
  freightCharges: z.coerce.number().min(0).default(0),
  otherCharges: z.array(quotationOtherChargeSchema).max(10).default([]),
  currency: z.enum(CURRENCIES).default('INR'),
  deliveryTerms: z.string().trim().min(2, 'Delivery terms required').max(300),
  paymentTerms: z.string().trim().min(2, 'Payment terms required').max(400),
  validUntil: z.string().datetime('Validity date is required'),
  notes: z.string().trim().max(2000).optional(),
  supportingDocumentIds: z.array(objectIdSchema).max(10).default([]),
  status: z.enum(SUPPLIER_QUOTATION_STATUSES).default('received'),
});

export const supplierQuotationStatusSchema = z.object({
  status: z.enum(SUPPLIER_QUOTATION_STATUSES),
});

export const purchaseOrderCreateSchema = z.object({
  supplierId: objectIdSchema,
  procurementRequestId: objectIdSchema.nullable().optional(),
  supplierQuotationId: objectIdSchema.nullable().optional(),
  orderId: objectIdSchema.nullable().optional(),
  items: z.array(quotationLineItemInputSchema).min(1).max(30),
  packagingCharges: z.coerce.number().min(0).default(0),
  freightCharges: z.coerce.number().min(0).default(0),
  otherCharges: z.array(quotationOtherChargeSchema).max(10).default([]),
  currency: z.enum(CURRENCIES).default('INR'),
  deliveryTerms: z.string().trim().min(2, 'Delivery terms required').max(400),
  paymentTerms: z.string().trim().min(2, 'Payment terms required').max(400),
  expectedDeliveryDate: z.string().datetime().nullable().optional(),
  notes: z.string().trim().max(2000).optional(),
  submitForApproval: z.boolean().default(false),
});

export const purchaseOrderFromQuoteSchema = z.object({
  orderId: objectIdSchema.nullable().optional(),
  deliveryTerms: z.string().trim().max(400).optional(),
  paymentTerms: z.string().trim().max(400).optional(),
  expectedDeliveryDate: z.string().datetime().nullable().optional(),
  notes: z.string().trim().max(2000).optional(),
  submitForApproval: z.boolean().default(false),
});

export const purchaseOrderReviseSchema = purchaseOrderCreateSchema
  .omit({ supplierId: true, procurementRequestId: true, supplierQuotationId: true, orderId: true, submitForApproval: true })
  .partial()
  .extend({
    revisionNote: z.string().trim().min(3, 'Revision note is required').max(600),
  });

export const purchaseOrderApproveSchema = z.object({
  decision: z.enum(['approved', 'rejected']),
  issueImmediately: z.boolean().default(false),
  note: z.string().trim().max(600).optional(),
});

export const purchaseOrderStatusSchema = z.object({
  status: z.enum(PURCHASE_ORDER_STATUSES),
  note: z.string().trim().max(600).optional(),
});

export const purchaseOrderQuerySchema = paginationQuerySchema.extend({
  status: z.enum(['all', ...PURCHASE_ORDER_STATUSES]).default('all'),
  supplierId: objectIdSchema.optional(),
  currency: z.enum(['all', ...CURRENCIES]).default('all'),
});

export const goodsReceiptItemSchema = z
  .object({
    poItemIndex: z.coerce.number().int().min(0),
    receivedQuantity: z.coerce.number().min(0).max(10_000_000),
    acceptedQuantity: z.coerce.number().min(0).max(10_000_000).default(0),
    rejectedQuantity: z.coerce.number().min(0).max(10_000_000).default(0),
    storageLocation: z.string().trim().max(160).optional(),
    batchLotRef: z.string().trim().max(120).optional(),
  })
  .refine((d) => d.acceptedQuantity + d.rejectedQuantity <= d.receivedQuantity + 0.0001, {
    message: 'Accepted + rejected quantities cannot exceed received quantity',
    path: ['acceptedQuantity'],
  });

export const goodsReceiptCreateSchema = z.object({
  receivedDate: z.string().datetime().optional(),
  items: z.array(goodsReceiptItemSchema).min(1).max(30),
  attachmentDocumentIds: z.array(objectIdSchema).max(15).default([]),
  notes: z.string().trim().max(2000).optional(),
});

export const qcCustomSpecSchema = z.object({
  label: z.string().trim().min(1).max(120),
  observed: z.string().trim().min(1).max(160),
  passed: z.boolean(),
});

export const goodsReceiptInspectSchema = z.object({
  overallResult: z.enum(['pass', 'conditional', 'fail']),
  productGradeChecked: z.string().trim().max(120).optional(),
  moisturePercent: z.coerce.number().min(0).max(100).nullable().optional(),
  brokenGrainPercent: z.coerce.number().min(0).max(100).nullable().optional(),
  foreignMatterPercent: z.coerce.number().min(0).max(100).nullable().optional(),
  packagingCondition: z.string().trim().max(200).optional(),
  customSpecs: z.array(qcCustomSpecSchema).max(15).default([]),
  itemDecisions: z
    .array(
      z
        .object({
          poItemIndex: z.coerce.number().int().min(0),
          acceptedQuantity: z.coerce.number().min(0),
          rejectedQuantity: z.coerce.number().min(0),
          storageLocation: z.string().trim().min(1).max(160),
          batchLotRef: z.string().trim().min(1).max(120),
        }),
    )
    .optional(),
  notes: z.string().trim().max(2000).optional(),
});

export const supplierPaymentRecordSchema = z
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

export const supplierDocUploadSchema = z.object({
  title: z.string().trim().min(2).max(200),
  category: z.enum(DOCUMENT_CATEGORIES).default('supplier_compliance'),
});

export const inventoryQuerySchema = paginationQuerySchema.extend({
  category: z.enum(['all', 'rice', 'soybean', 'other']).default('all'),
  qcStatus: z.enum(['all', ...QC_RESULTS]).default('all'),
});

export type SupplierCreateInput = z.infer<typeof supplierCreateSchema>;
export type SupplierUpdateInput = z.infer<typeof supplierUpdateSchema>;
export type SupplierVerificationInput = z.infer<typeof supplierVerificationSchema>;
export type SupplierNoteInput = z.infer<typeof supplierNoteSchema>;
export type SupplierQueryInput = z.infer<typeof supplierQuerySchema>;
export type SupplierProductCreateInput = z.infer<typeof supplierProductCreateSchema>;
export type SupplierProductUpdateInput = z.infer<typeof supplierProductUpdateSchema>;
export type ProcurementRequestCreateInput = z.infer<typeof procurementRequestCreateSchema>;
export type ProcurementRequestApproveInput = z.infer<typeof procurementRequestApproveSchema>;
export type ProcurementRequestQueryInput = z.infer<typeof procurementRequestQuerySchema>;
export type SupplierQuotationCreateInput = z.infer<typeof supplierQuotationCreateSchema>;
export type SupplierQuotationStatusInput = z.infer<typeof supplierQuotationStatusSchema>;
export type PurchaseOrderCreateInput = z.infer<typeof purchaseOrderCreateSchema>;
export type PurchaseOrderFromQuoteInput = z.infer<typeof purchaseOrderFromQuoteSchema>;
export type PurchaseOrderReviseInput = z.infer<typeof purchaseOrderReviseSchema>;
export type PurchaseOrderApproveInput = z.infer<typeof purchaseOrderApproveSchema>;
export type PurchaseOrderStatusInput = z.infer<typeof purchaseOrderStatusSchema>;
export type PurchaseOrderQueryInput = z.infer<typeof purchaseOrderQuerySchema>;
export type GoodsReceiptCreateInput = z.infer<typeof goodsReceiptCreateSchema>;
export type GoodsReceiptInspectInput = z.infer<typeof goodsReceiptInspectSchema>;
export type SupplierPaymentRecordInput = z.infer<typeof supplierPaymentRecordSchema>;
export type SupplierDocUploadInput = z.infer<typeof supplierDocUploadSchema>;
export type InventoryQueryInput = z.infer<typeof inventoryQuerySchema>;
