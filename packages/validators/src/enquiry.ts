import { z } from 'zod';
import {
  BUYER_CLASSIFICATIONS,
  CURRENCIES,
  ENQUIRY_PRIORITIES,
  ENQUIRY_SOURCES,
  ENQUIRY_STATUSES,
  INCOTERMS,
  LEAD_STAGES,
} from '@jd/shared';
import {
  emailSchema,
  objectIdSchema,
  paginationQuerySchema,
  phoneSchema,
} from './common.js';

export const publicEnquirySchema = z.object({
  type: z.enum(['general', 'rfq']).default('rfq'),
  source: z.enum(ENQUIRY_SOURCES).optional(),
  companyName: z.string().trim().min(2, 'Company name is required').max(160),
  contactName: z.string().trim().min(2, 'Contact name is required').max(120),
  email: emailSchema,
  phone: phoneSchema,
  country: z.string().trim().min(2, 'Destination country is required').max(100),
  productInterest: z.string().trim().min(2, 'Product interest is required').max(160),
  productId: objectIdSchema.nullable().optional(),
  quantity: z.string().trim().max(80).optional(),
  packagingRequirement: z.string().trim().max(160).optional(),
  preferredIncoterm: z.enum(INCOTERMS).optional(),
  destinationPort: z.string().trim().max(120).optional(),
  attachmentIds: z.array(objectIdSchema).max(5).optional(),
  message: z
    .string()
    .trim()
    .min(10, 'Please include details about your requirement (at least 10 characters)')
    .max(3000),
});

export const adminEnquiryCreateSchema = publicEnquirySchema.extend({
  source: z.enum(ENQUIRY_SOURCES).default('manual_admin'),
  priority: z.enum(ENQUIRY_PRIORITIES).default('medium'),
  status: z.enum(ENQUIRY_STATUSES).default('new'),
  assignedTo: objectIdSchema.nullable().optional(),
  buyerId: objectIdSchema.nullable().optional(),
  followUpAt: z.string().datetime().nullable().optional(),
  followUpNote: z.string().trim().max(500).optional(),
});

export const adminEnquiryUpdateSchema = z.object({
  type: z.enum(['general', 'rfq']).optional(),
  source: z.enum(ENQUIRY_SOURCES).optional(),
  companyName: z.string().trim().min(2).max(160).optional(),
  contactName: z.string().trim().min(2).max(120).optional(),
  email: emailSchema.optional(),
  phone: phoneSchema.optional(),
  country: z.string().trim().min(2).max(100).optional(),
  productInterest: z.string().trim().min(2).max(160).optional(),
  productId: objectIdSchema.nullable().optional(),
  quantity: z.string().trim().max(80).optional(),
  packagingRequirement: z.string().trim().max(160).optional(),
  preferredIncoterm: z.enum(INCOTERMS).nullable().optional(),
  destinationPort: z.string().trim().max(120).optional(),
  message: z.string().trim().min(5).max(3000).optional(),
  status: z.enum(ENQUIRY_STATUSES).optional(),
  priority: z.enum(ENQUIRY_PRIORITIES).optional(),
  leadStage: z.enum(LEAD_STAGES).optional(),
  lostReason: z.string().trim().max(500).optional(),
});

export const enquiryAssignSchema = z.object({
  assignedTo: objectIdSchema.nullable(),
  note: z.string().trim().max(500).optional(),
});

export const enquiryNoteSchema = z.object({
  note: z.string().trim().min(2, 'Internal note cannot be empty').max(2000),
});

export const enquiryFollowUpSchema = z.object({
  followUpAt: z.string().datetime().nullable().optional(),
  followUpNote: z.string().trim().max(500).optional(),
  markCompleted: z.boolean().optional(),
  sendReminderEmail: z.boolean().optional(),
});

export const enquiryQuerySchema = paginationQuerySchema.extend({
  status: z.enum(['all', ...ENQUIRY_STATUSES]).default('all'),
  priority: z.enum(['all', ...ENQUIRY_PRIORITIES]).default('all'),
  source: z.enum(['all', ...ENQUIRY_SOURCES]).default('all'),
  leadStage: z.enum(['all', ...LEAD_STAGES]).default('all'),
  type: z.enum(['all', 'general', 'rfq']).default('all'),
  country: z.string().trim().max(100).optional(),
  assignedTo: z.string().trim().max(60).optional(),
  followUpFilter: z.enum(['all', 'pending', 'overdue', 'completed']).default('all'),
  dateFrom: z.string().datetime().optional(),
  dateTo: z.string().datetime().optional(),
});

export const buyerContactSchema = z.object({
  name: z.string().trim().min(2).max(120),
  role: z.string().trim().max(100).optional(),
  email: emailSchema,
  phone: z.string().trim().max(40).optional(),
  isPrimary: z.boolean().default(false),
});

export const buyerCreateSchema = z.object({
  companyName: z.string().trim().min(2).max(180),
  country: z.string().trim().min(2).max(100),
  region: z.string().trim().max(100).optional(),
  city: z.string().trim().max(100).optional(),
  address: z.string().trim().max(400).optional(),
  primaryEmail: emailSchema,
  phone: phoneSchema.optional(),
  website: z.string().trim().max(240).optional(),
  businessType: z.string().trim().max(120).optional(),
  classification: z.enum(BUYER_CLASSIFICATIONS).optional(),
  productInterests: z.array(z.string().trim().min(1).max(120)).default([]),
  preferredPackaging: z.array(z.string().trim().min(1).max(120)).default([]),
  destinationPorts: z.array(z.string().trim().min(1).max(120)).default([]),
  communicationPreference: z.enum(['email', 'phone', 'whatsapp']).default('email'),
  accountOwnerId: objectIdSchema.nullable().optional(),
  contacts: z.array(buyerContactSchema).default([]),
  preferredIncoterms: z.enum(INCOTERMS).optional(),
  preferredCurrency: z.enum(CURRENCIES).default('USD'),
  onboardingStatus: z.enum(['lead', 'invited', 'active', 'suspended']).default('lead'),
  leadSource: z.string().trim().max(80).optional(),
  confirmCreateDespiteMatch: z.boolean().optional(),
});

export const buyerUpdateSchema = buyerCreateSchema.partial();

export const buyerNoteSchema = z.object({
  note: z.string().trim().min(2, 'Buyer note cannot be empty').max(2000),
});

export const buyerCommunicationSchema = z.object({
  channel: z.enum(['email', 'phone', 'whatsapp', 'meeting', 'portal']),
  summary: z.string().trim().min(3, 'Communication summary is required').max(2000),
});

export const buyerQuerySchema = paginationQuerySchema.extend({
  onboardingStatus: z.enum(['all', 'lead', 'invited', 'active', 'suspended']).default('all'),
  classification: z.enum(['all', ...BUYER_CLASSIFICATIONS]).default('all'),
  country: z.string().trim().max(100).optional(),
  accountOwnerId: z.string().trim().max(60).optional(),
  includeArchived: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
});

export const enquiryConvertToBuyerSchema = z.object({
  mode: z.enum(['auto', 'create_new', 'link_existing']).default('auto'),
  existingBuyerId: objectIdSchema.optional(),
  confirmCreateDespiteMatch: z.boolean().optional(),
  companyName: z.string().trim().min(2).max(180).optional(),
  country: z.string().trim().min(2).max(100).optional(),
  region: z.string().trim().max(100).optional(),
  city: z.string().trim().max(100).optional(),
  address: z.string().trim().max(400).optional(),
  website: z.string().trim().max(240).optional(),
  businessType: z.string().trim().max(120).optional(),
  classification: z.enum(BUYER_CLASSIFICATIONS).optional(),
  preferredCurrency: z.enum(CURRENCIES).optional(),
  preferredIncoterms: z.enum(INCOTERMS).optional(),
  communicationPreference: z.enum(['email', 'phone', 'whatsapp']).optional(),
  destinationPorts: z.array(z.string().trim().min(1).max(120)).optional(),
  preferredPackaging: z.array(z.string().trim().min(1).max(120)).optional(),
  accountOwnerId: objectIdSchema.nullable().optional(),
});

export const crmConfigUpdateSchema = z.object({
  enquiryStatuses: z
    .array(
      z.object({
        key: z.enum(ENQUIRY_STATUSES),
        label: z.string().trim().min(2).max(60),
        enabled: z.boolean(),
        sortOrder: z.coerce.number().int().min(0),
        tone: z.enum(['neutral', 'blue', 'gold', 'success', 'warning', 'danger']),
      }),
    )
    .optional(),
  scoringCriteria: z
    .object({
      hasCompanyAndWorkEmail: z.coerce.number().int().min(0).max(50),
      hasPhoneNumber: z.coerce.number().int().min(0).max(50),
      isRfqOrProductEnquiry: z.coerce.number().int().min(0).max(50),
      hasQuantitySpecified: z.coerce.number().int().min(0).max(50),
      hasDestinationPortOrIncoterm: z.coerce.number().int().min(0).max(50),
      hasPackagingDetails: z.coerce.number().int().min(0).max(50),
      hasDetailedMessage: z.coerce.number().int().min(0).max(50),
      highPriorityOrUrgentBonus: z.coerce.number().int().min(0).max(50),
      qualifiedThreshold: z.coerce.number().int().min(10).max(100),
    })
    .optional(),
  autoAssignFollowUpHours: z.coerce.number().int().min(1).max(720).optional(),
});

export const crmDashboardQuerySchema = z.object({
  dateFrom: z.string().datetime().optional(),
  dateTo: z.string().datetime().optional(),
});

export type PublicEnquiryInput = z.infer<typeof publicEnquirySchema>;
export type AdminEnquiryCreateInput = z.infer<typeof adminEnquiryCreateSchema>;
export type AdminEnquiryUpdateInput = z.infer<typeof adminEnquiryUpdateSchema>;
export type BuyerCreateInput = z.infer<typeof buyerCreateSchema>;
export type BuyerUpdateInput = z.infer<typeof buyerUpdateSchema>;
export type EnquiryConvertToBuyerInput = z.infer<typeof enquiryConvertToBuyerSchema>;
export type CrmConfigUpdateInput = z.infer<typeof crmConfigUpdateSchema>;
