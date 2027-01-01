export * from './role.schema.js';
export * from './user.schema.js';
export * from './category.schema.js';
export * from './product.schema.js';
export * from './enquiry.schema.js';
export * from './rfq.schema.js';
export * from './buyer.schema.js';
export * from './supplier.schema.js';
export * from './supplier-product.schema.js';
export * from './procurement.schema.js';
export * from './procurement-request.schema.js';
export * from './supplier-quotation.schema.js';
export * from './purchase-order.schema.js';
export * from './goods-receipt.schema.js';
export * from './inventory-item.schema.js';
export * from './quotation.schema.js';
export * from './order.schema.js';
export * from './shipment.schema.js';
export * from './document.schema.js';
export * from './payment.schema.js';
export * from './notification.schema.js';
export * from './cms-page.schema.js';
export * from './cms-version.schema.js';
export * from './cms-site-settings.schema.js';
export * from './cms-faq.schema.js';
export * from './media-asset.schema.js';
export * from './audit-log.schema.js';

export const SCHEMA_COLLECTION_NAMES = [
  'roles',
  'users',
  'categories',
  'products',
  'enquiries',
  'rfqs',
  'buyers',
  'suppliers',
  'supplier_products',
  'procurements',
  'procurement_requests',
  'supplier_quotations',
  'purchase_orders',
  'goods_receipts',
  'inventory_items',
  'quotations',
  'orders',
  'shipments',
  'documents',
  'payments',
  'notifications',
  'cms_pages',
  'cms_versions',
  'cms_site_settings',
  'cms_faqs',
  'media_assets',
  'audit_logs',
] as const;

export type SchemaCollectionName = (typeof SCHEMA_COLLECTION_NAMES)[number];
