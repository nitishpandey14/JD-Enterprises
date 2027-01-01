import {
  PROCUREMENT_REQUEST_STATUS_LABELS,
  PURCHASE_ORDER_STATUS_LABELS,
  QC_RESULT_LABELS,
  SUPPLIER_QUOTATION_STATUS_LABELS,
  type PoApprovalStatus,
  type ProcurementRequestStatus,
  type PurchaseOrderStatus,
  type QcResult,
  type SupplierBusinessType,
  type SupplierQuotationStatus,
  type SupplierVerifiedStatus,
} from '@jd/shared';

export type StatusTone =
  | 'default'
  | 'neutral'
  | 'ice'
  | 'blue'
  | 'sky'
  | 'navy'
  | 'gold'
  | 'success'
  | 'warning'
  | 'danger';

export const SUPPLIER_VERIFIED_LABELS: Record<SupplierVerifiedStatus, string> = {
  pending: 'Pending Verification',
  verified: 'Verified Supplier',
  suspended: 'Suspended / Hold',
};

export const SUPPLIER_VERIFIED_TONES: Record<SupplierVerifiedStatus, StatusTone> = {
  pending: 'warning',
  verified: 'success',
  suspended: 'danger',
};

export const SUPPLIER_BUSINESS_TYPE_LABELS: Record<SupplierBusinessType, string> = {
  mill: 'Rice / Grain Mill',
  processor: 'Processing Unit',
  trader: 'Domestic Trader',
  aggregator: 'Mandi / Aggregator',
  cooperative: 'Co-operative / FPO',
  exporter: 'Verified Exporter',
  other: 'Other Supplier',
};

export const PR_STATUS_TONES: Record<ProcurementRequestStatus, StatusTone> = {
  draft: 'default',
  submitted: 'blue',
  pending_approval: 'warning',
  approved: 'success',
  rejected: 'danger',
  po_issued: 'sky',
  cancelled: 'danger',
};

export const SUPPLIER_QUOTE_STATUS_TONES: Record<SupplierQuotationStatus, StatusTone> = {
  draft: 'default',
  received: 'blue',
  under_comparison: 'warning',
  shortlisted: 'sky',
  selected: 'success',
  rejected: 'danger',
  expired: 'default',
};

export const PO_STATUS_TONES: Record<PurchaseOrderStatus, StatusTone> = {
  draft: 'default',
  pending_approval: 'warning',
  approved: 'blue',
  issued: 'sky',
  acknowledged: 'blue',
  partially_received: 'warning',
  received: 'success',
  completed: 'success',
  cancelled: 'danger',
};

export const PO_APPROVAL_LABELS: Record<PoApprovalStatus, string> = {
  not_submitted: 'Not Submitted',
  pending_approval: 'Pending Approval',
  approved: 'Approved',
  rejected: 'Rejected',
};

export const PO_APPROVAL_TONES: Record<PoApprovalStatus, StatusTone> = {
  not_submitted: 'default',
  pending_approval: 'warning',
  approved: 'success',
  rejected: 'danger',
};

export const QC_RESULT_TONES: Record<QcResult, StatusTone> = {
  pending: 'warning',
  pass: 'success',
  conditional: 'sky',
  fail: 'danger',
};

export {
  PROCUREMENT_REQUEST_STATUS_LABELS,
  PURCHASE_ORDER_STATUS_LABELS,
  QC_RESULT_LABELS,
  SUPPLIER_QUOTATION_STATUS_LABELS,
};
