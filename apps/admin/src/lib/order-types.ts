import type { DocumentCategory, OrderStatus, PaymentStatus, PaymentType } from '@jd/shared';

export const ORDER_STATUS_TONES: Record<
  OrderStatus,
  'neutral' | 'blue' | 'gold' | 'success' | 'warning' | 'danger'
> = {
  draft: 'neutral',
  pending_confirmation: 'warning',
  confirmed: 'blue',
  advance_payment_pending: 'warning',
  payment_partially_received: 'gold',
  procurement_in_progress: 'blue',
  quality_inspection: 'gold',
  ready_for_shipment: 'blue',
  shipment_in_progress: 'blue',
  delivered: 'success',
  completed: 'success',
  on_hold: 'danger',
  cancelled: 'danger',
};

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  pending: 'Pending',
  partial: 'Partially Paid',
  paid: 'Fully Paid',
  overdue: 'Overdue',
  cancelled: 'Cancelled',
};

export const PAYMENT_STATUS_TONES: Record<
  PaymentStatus,
  'neutral' | 'blue' | 'gold' | 'success' | 'warning' | 'danger'
> = {
  pending: 'warning',
  partial: 'gold',
  paid: 'success',
  overdue: 'danger',
  cancelled: 'neutral',
};

export const PAYMENT_TYPE_LABELS: Record<PaymentType, string> = {
  invoice: 'Invoice / Proforma',
  advance: 'Advance Remittance',
  balance: 'Balance Payment',
  refund: 'Refund Adjustment',
};

export const ORDER_DOC_CATEGORY_LABELS: Record<DocumentCategory, string> = {
  order_confirmation: 'Order Confirmation',
  purchase_order: 'Purchase Order (PO)',
  purchase_order_pdf: 'Purchase Order PDF',
  proforma_invoice: 'Proforma Invoice (PI)',
  commercial_invoice: 'Commercial Invoice',
  packing_list: 'Packing List',
  shipping_instructions: 'Shipping Instructions',
  bill_of_lading: 'Bill of Lading (B/L)',
  certificate_of_origin: 'Certificate of Origin',
  phytosanitary_certificate: 'Phytosanitary Certificate',
  fumigation_certificate: 'Fumigation Certificate',
  insurance_certificate: 'Marine Insurance Certificate',
  quotation_pdf: 'Quotation PDF',
  supplier_quote: 'Supplier Quotation',
  quality_report: 'QC Inspection Report',
  supplier_compliance: 'Supplier Compliance Doc',
  goods_receipt: 'Goods Receipt Note (GRN)',
  product_image: 'Product Image',
  compliance: 'Compliance Certificate',
  other: 'Supporting Document',
};
