export const ROLE_NAMES = [
  'super_admin',
  'admin',
  'manager',
  'crm_executive',
  'sales_executive',
  'finance_manager',
  'website_admin',
  'content_editor',
  'seo_manager',
  'media_manager',
  'sales_manager',
  'operations_manager',
  'finance_officer',
  'viewer',
  'buyer',
] as const;

export type RoleName = (typeof ROLE_NAMES)[number];

export const PRIVILEGED_ADMIN_ROLES: readonly RoleName[] = [
  'super_admin',
  'admin',
  'manager',
  'finance_manager',
  'website_admin',
];

export const PERMISSIONS = {
  ALL: '*',
  DASHBOARD_VIEW: 'dashboard:view',
  USERS_READ: 'users:read',
  USERS_MANAGE: 'users:manage',
  ROLES_MANAGE: 'roles:manage',
  SESSIONS_REVOKE: 'sessions:revoke',
  SETTINGS_READ: 'settings:read',
  SETTINGS_WRITE: 'settings:write',
  PRODUCTS_READ: 'products:read',
  PRODUCTS_WRITE: 'products:write',
  PRODUCTS_PUBLISH: 'products:publish',
  CMS_READ: 'cms:read',
  CMS_EDIT_DRAFT: 'cms:edit_draft',
  CMS_PREVIEW: 'cms:preview',
  CMS_PUBLISH: 'cms:publish',
  CMS_ROLLBACK: 'cms:rollback',
  CMS_BRANDING_WRITE: 'cms:branding_write',
  CMS_SEO_WRITE: 'cms:seo_write',
  CMS_PAGES_DELETE: 'cms:pages_delete',
  MEDIA_READ: 'media:read',
  MEDIA_WRITE: 'media:write',
  MEDIA_DELETE: 'media:delete',
  CREDENTIALS_VERIFY: 'credentials:verify',
  CRM_READ: 'crm:read',
  CRM_WRITE: 'crm:write',
  ENQUIRIES_READ: 'enquiries:read',
  ENQUIRIES_WRITE: 'enquiries:write',
  ENQUIRIES_ASSIGN: 'enquiries:assign',
  ENQUIRIES_DELETE: 'enquiries:delete',
  BUYERS_READ: 'buyers:read',
  BUYERS_WRITE: 'buyers:write',
  BUYERS_DELETE: 'buyers:delete',
  CRM_EXPORT: 'crm:export',
  QUOTATIONS_READ: 'quotations:read',
  QUOTATIONS_WRITE: 'quotations:write',
  QUOTATIONS_APPROVE: 'quotations:approve',
  RFQS_READ: 'rfqs:read',
  RFQS_WRITE: 'rfqs:write',
  RFQS_ASSIGN: 'rfqs:assign',
  RFQS_DELETE: 'rfqs:delete',
  ORDERS_READ: 'orders:read',
  ORDERS_WRITE: 'orders:write',
  ORDERS_ASSIGN: 'orders:assign',
  ORDERS_DELETE: 'orders:delete',
  ORDERS_EXPORT: 'orders:export',
  SUPPLIERS_READ: 'suppliers:read',
  SUPPLIERS_WRITE: 'suppliers:write',
  SUPPLIERS_VERIFY: 'suppliers:verify',
  PROCUREMENTS_READ: 'procurements:read',
  PROCUREMENTS_WRITE: 'procurements:write',
  PROCUREMENTS_APPROVE: 'procurements:approve',
  INVENTORY_READ: 'inventory:read',
  INVENTORY_WRITE: 'inventory:write',
  SHIPMENTS_READ: 'shipments:read',
  SHIPMENTS_WRITE: 'shipments:write',
  DOCUMENTS_READ: 'documents:read',
  DOCUMENTS_WRITE: 'documents:write',
  DOCUMENTS_DELETE: 'documents:delete',
  PAYMENTS_READ: 'payments:read',
  PAYMENTS_WRITE: 'payments:write',
  FINANCE_READ: 'finance:read',
  FINANCE_WRITE: 'finance:write',
  REPORTS_READ: 'reports:read',
  AUDIT_READ: 'audit:read',
  PORTAL_SELF: 'portal:self',
} as const;

export type PermissionCode = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

export const CURRENCIES = ['USD', 'AED', 'INR', 'EUR', 'SAR'] as const;
export type CurrencyCode = (typeof CURRENCIES)[number];

export const INCOTERMS = ['FOB', 'CIF', 'CFR', 'EXW', 'DAP', 'DDP'] as const;
export type IncotermCode = (typeof INCOTERMS)[number];

export const PRODUCT_STATUSES = ['draft', 'published', 'archived'] as const;
export type ProductStatus = (typeof PRODUCT_STATUSES)[number];

export const CMS_PAGE_STATUSES = ['draft', 'published', 'archived'] as const;
export type CmsPageStatus = (typeof CMS_PAGE_STATUSES)[number];

export const CMS_SECTION_TEMPLATES = [
  'hero_slider',
  'company_intro',
  'about_overview',
  'product_showcase',
  'featured_products',
  'quality_standards',
  'sourcing_process',
  'export_process',
  'global_markets',
  'why_choose_us',
  'faq_list',
  'cta_banner',
  'contact_block',
  'rich_text_section',
  'spec_table',
] as const;
export type CmsSectionTemplate = (typeof CMS_SECTION_TEMPLATES)[number];

export const ENQUIRY_STATUSES = [
  'new',
  'under_review',
  'qualified',
  'quotation_pending',
  'quotation_sent',
  'negotiation',
  'converted',
  'lost',
  'archived',
] as const;
export type EnquiryStatus = (typeof ENQUIRY_STATUSES)[number];

export const ENQUIRY_SOURCES = [
  'website_contact',
  'website_rfq',
  'website_product',
  'manual_admin',
  'email',
  'referral',
  'trade_show',
] as const;
export type EnquirySource = (typeof ENQUIRY_SOURCES)[number];

export const ENQUIRY_PRIORITIES = ['low', 'medium', 'high', 'urgent'] as const;
export type EnquiryPriority = (typeof ENQUIRY_PRIORITIES)[number];

export const LEAD_STAGES = [
  'new',
  'contacted',
  'qualified',
  'converted',
  'disqualified',
] as const;
export type LeadStage = (typeof LEAD_STAGES)[number];

export const BUYER_CLASSIFICATIONS = [
  'importer',
  'wholesaler',
  'distributor',
  'retailer',
  'processor',
  'broker',
  'institutional',
] as const;
export type BuyerClassification = (typeof BUYER_CLASSIFICATIONS)[number];

export const RFQ_STATUSES = [
  'draft',
  'submitted',
  'under_review',
  'clarification_required',
  'quotation_in_progress',
  'quoted',
  'accepted',
  'rejected',
  'cancelled',
  'expired',
] as const;
export type RfqStatus = (typeof RFQ_STATUSES)[number];

export const QUOTATION_STATUSES = [
  'draft',
  'sent',
  'revised',
  'clarification_required',
  'accepted',
  'rejected',
  'expired',
  'cancelled',
] as const;
export type QuotationStatus = (typeof QUOTATION_STATUSES)[number];

export const ORDER_STATUSES = [
  'draft',
  'pending_confirmation',
  'confirmed',
  'advance_payment_pending',
  'payment_partially_received',
  'procurement_in_progress',
  'quality_inspection',
  'ready_for_shipment',
  'shipment_in_progress',
  'delivered',
  'completed',
  'on_hold',
  'cancelled',
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const SHIPMENT_STATUSES = [
  'scheduled',
  'stuffing',
  'gate_in',
  'departed',
  'in_transit',
  'arrived',
  'customs_cleared',
  'delivered',
  'cancelled',
] as const;
export type ShipmentStatus = (typeof SHIPMENT_STATUSES)[number];

export const DOCUMENT_CATEGORIES = [
  'order_confirmation',
  'purchase_order',
  'purchase_order_pdf',
  'proforma_invoice',
  'commercial_invoice',
  'packing_list',
  'shipping_instructions',
  'bill_of_lading',
  'certificate_of_origin',
  'phytosanitary_certificate',
  'fumigation_certificate',
  'insurance_certificate',
  'quotation_pdf',
  'supplier_quote',
  'quality_report',
  'supplier_compliance',
  'goods_receipt',
  'product_image',
  'compliance',
  'other',
] as const;
export type DocumentCategory = (typeof DOCUMENT_CATEGORIES)[number];

export const DOCUMENT_VISIBILITIES = [
  'public',
  'admin_only',
  'buyer_authorized',
] as const;
export type DocumentVisibility = (typeof DOCUMENT_VISIBILITIES)[number];

export const PAYMENT_TYPES = ['invoice', 'advance', 'balance', 'refund'] as const;
export type PaymentType = (typeof PAYMENT_TYPES)[number];

export const PAYMENT_STATUSES = [
  'pending',
  'partial',
  'paid',
  'overdue',
  'cancelled',
] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const SUPPLIER_BUSINESS_TYPES = [
  'mill',
  'processor',
  'trader',
  'aggregator',
  'cooperative',
  'exporter',
  'other',
] as const;
export type SupplierBusinessType = (typeof SUPPLIER_BUSINESS_TYPES)[number];

export const SUPPLIER_VERIFIED_STATUSES = ['pending', 'verified', 'suspended'] as const;
export type SupplierVerifiedStatus = (typeof SUPPLIER_VERIFIED_STATUSES)[number];

export const PROCUREMENT_REQUEST_STATUSES = [
  'draft',
  'submitted',
  'pending_approval',
  'approved',
  'rejected',
  'po_issued',
  'cancelled',
] as const;
export type ProcurementRequestStatus = (typeof PROCUREMENT_REQUEST_STATUSES)[number];

export const SUPPLIER_QUOTATION_STATUSES = [
  'draft',
  'received',
  'under_comparison',
  'shortlisted',
  'selected',
  'rejected',
  'expired',
] as const;
export type SupplierQuotationStatus = (typeof SUPPLIER_QUOTATION_STATUSES)[number];

export const PURCHASE_ORDER_STATUSES = [
  'draft',
  'pending_approval',
  'approved',
  'issued',
  'acknowledged',
  'partially_received',
  'received',
  'completed',
  'cancelled',
] as const;
export type PurchaseOrderStatus = (typeof PURCHASE_ORDER_STATUSES)[number];

export const PO_APPROVAL_STATUSES = [
  'not_submitted',
  'pending_approval',
  'approved',
  'rejected',
] as const;
export type PoApprovalStatus = (typeof PO_APPROVAL_STATUSES)[number];

export const QC_RESULTS = ['pending', 'pass', 'conditional', 'fail'] as const;
export type QcResult = (typeof QC_RESULTS)[number];
