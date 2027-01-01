import type {
  CurrencyCode,
  DocumentCategory,
  PaymentStatus,
  PaymentType,
  PoApprovalStatus,
  ProcurementRequestStatus,
  PurchaseOrderStatus,
  QcResult,
  SupplierBusinessType,
  SupplierQuotationStatus,
  SupplierVerifiedStatus,
} from '../constants/domain.js';

export const PROCUREMENT_REQUEST_STATUS_LABELS: Record<ProcurementRequestStatus, string> = {
  draft: 'Draft',
  submitted: 'Submitted',
  pending_approval: 'Pending Approval',
  approved: 'Approved',
  rejected: 'Rejected',
  po_issued: 'PO Issued',
  cancelled: 'Cancelled',
};

export const SUPPLIER_QUOTATION_STATUS_LABELS: Record<SupplierQuotationStatus, string> = {
  draft: 'Draft',
  received: 'Received',
  under_comparison: 'Under Comparison',
  shortlisted: 'Shortlisted',
  selected: 'Selected',
  rejected: 'Rejected',
  expired: 'Expired',
};

export const PURCHASE_ORDER_STATUS_LABELS: Record<PurchaseOrderStatus, string> = {
  draft: 'Draft',
  pending_approval: 'Pending Approval',
  approved: 'Approved',
  issued: 'Issued to Supplier',
  acknowledged: 'Acknowledged',
  partially_received: 'Partially Received',
  received: 'Goods Received',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

export const QC_RESULT_LABELS: Record<QcResult, string> = {
  pending: 'Pending Inspection',
  pass: 'Passed',
  conditional: 'Conditional Acceptance',
  fail: 'Failed / Rejected',
};

export interface SupplierContactDto {
  name: string;
  role?: string;
  email?: string;
  phone: string;
  isPrimary?: boolean;
}

export interface SupplierProductDto {
  id: string;
  supplierId: string;
  productId: string | null;
  category: 'rice' | 'soybean' | 'other';
  productName: string;
  grade: string;
  specifications?: string;
  availableQuantity: number;
  unit: string;
  packaging: string;
  origin: string;
  indicativePrice: number;
  currency: CurrencyCode;
  availableFrom: string | null;
  availableUntil: string | null;
  qualityDocumentIds: string[];
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SupplierDocumentRefDto {
  id: string;
  title: string;
  category: DocumentCategory;
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
}

export interface SupplierDto {
  id: string;
  supplierCode: string;
  companyName: string;
  businessType: SupplierBusinessType;
  location: string;
  state: string;
  country: string;
  region?: string;
  address?: string;
  email?: string;
  phone?: string;
  website?: string;
  productCategories: Array<'rice' | 'soybean' | 'other'>;
  productsSupplied: string[];
  contacts: SupplierContactDto[];
  verifiedStatus: SupplierVerifiedStatus;
  verifiedByName?: string | null;
  verifiedAt?: string | null;
  verificationNote?: string;
  isActive: boolean;
  notes?: string;
  internalNotes: Array<{
    authorId: string;
    authorName: string;
    note: string;
    createdAt: string;
  }>;
  activities: Array<{
    id: string;
    eventType: string;
    summary: string;
    actorName?: string | null;
    createdAt: string;
  }>;
  catalogCount?: number;
  products?: SupplierProductDto[];
  documents?: SupplierDocumentRefDto[];
  createdAt: string;
  updatedAt: string;
}

export interface ProcurementLineItemDto {
  productId: string | null;
  productName: string;
  grade: string;
  specifications?: string;
  quantity: number;
  unit: string;
  packagingRequirement?: string;
}

export interface ProcurementRequestDto {
  id: string;
  requestNumber: string;
  order: { id: string; orderNumber: string } | null;
  selectedSupplier: { id: string; companyName: string; verifiedStatus: SupplierVerifiedStatus } | null;
  preferredSuppliers: Array<{ id: string; companyName: string }>;
  items: ProcurementLineItemDto[];
  requiredDate: string | null;
  notes?: string;
  status: ProcurementRequestStatus;
  approvedByName?: string | null;
  approvedAt?: string | null;
  approvalNote?: string;
  quotationsCount?: number;
  activities: Array<{
    id: string;
    eventType: string;
    summary: string;
    actorName?: string | null;
    createdAt: string;
  }>;
  createdAt: string;
  updatedAt: string;
}

export interface SupplierQuotationItemDto {
  productId: string | null;
  productName: string;
  grade: string;
  specifications?: string;
  packaging: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  lineTotal: number;
}

export interface SupplierQuotationDto {
  id: string;
  quoteNumber: string;
  procurementRequest: { id: string; requestNumber: string } | null;
  supplier: {
    id: string;
    companyName: string;
    location: string;
    state: string;
    verifiedStatus: SupplierVerifiedStatus;
  };
  items: SupplierQuotationItemDto[];
  packagingCharges: number;
  freightCharges: number;
  otherCharges: Array<{ label: string; amount: number }>;
  subtotal: number;
  totalAmount: number;
  currency: CurrencyCode;
  deliveryTerms: string;
  paymentTerms: string;
  validUntil: string;
  notes?: string;
  supportingDocumentIds: string[];
  status: SupplierQuotationStatus;
  createdAt: string;
  updatedAt: string;
}

export interface SupplierQuotationComparisonDto {
  procurementRequestId: string | null;
  quotations: SupplierQuotationDto[];
  lowestTotalByCurrency: Array<{
    currency: CurrencyCode;
    quotationId: string;
    quoteNumber: string;
    supplierName: string;
    totalAmount: number;
  }>;
}

export interface PurchaseOrderDto {
  id: string;
  poNumber: string;
  supplier: {
    id: string;
    supplierCode: string;
    companyName: string;
    location: string;
    state: string;
    country: string;
    email?: string;
    phone?: string;
    verifiedStatus: SupplierVerifiedStatus;
  };
  procurementRequest: { id: string; requestNumber: string } | null;
  supplierQuotation: { id: string; quoteNumber: string } | null;
  order: { id: string; orderNumber: string } | null;
  revisionNumber: number;
  revisions: Array<{
    revisionNumber: number;
    revisionNote?: string;
    totalAmount: number;
    currency: CurrencyCode;
    expectedDeliveryDate: string | null;
    revisedByName: string;
    revisedAt: string;
  }>;
  items: SupplierQuotationItemDto[];
  subtotal: number;
  packagingCharges: number;
  freightCharges: number;
  otherCharges: Array<{ label: string; amount: number }>;
  chargesTotal: number;
  totalAmount: number;
  currency: CurrencyCode;
  deliveryTerms: string;
  paymentTerms: string;
  expectedDeliveryDate: string | null;
  notes?: string;
  approvalStatus: PoApprovalStatus;
  approvedByName?: string | null;
  approvedAt?: string | null;
  approvalNote?: string;
  status: PurchaseOrderStatus;
  pdfDocumentId: string | null;
  paymentStatus: PaymentStatus;
  paymentSummary: {
    totalPoValue: number;
    totalPaid: number;
    unverifiedPending: number;
    outstandingAmount: number;
    paymentStatus: PaymentStatus;
    verifiedPaymentCount: number;
  };
  payments?: Array<{
    id: string;
    invoiceNumber: string | null;
    type: PaymentType;
    currency: CurrencyCode;
    amount: number;
    paidAmount: number;
    paidAt: string | null;
    method?: string;
    reference?: string;
    status: PaymentStatus;
    verified: boolean;
    verifiedByName?: string | null;
    verifiedAt?: string | null;
    notes?: string;
    createdAt: string;
  }>;
  goodsReceiptsCount?: number;
  statusHistory: Array<{
    status: PurchaseOrderStatus;
    note?: string;
    changedByName?: string | null;
    changedAt: string;
  }>;
  activities: Array<{
    id: string;
    eventType: string;
    summary: string;
    actorName?: string | null;
    createdAt: string;
  }>;
  createdAt: string;
  updatedAt: string;
}

export interface GoodsReceiptItemDto {
  poItemIndex: number;
  productId: string | null;
  productName: string;
  grade: string;
  unit: string;
  orderedQuantity: number;
  receivedQuantity: number;
  acceptedQuantity: number;
  rejectedQuantity: number;
  shortageQuantity: number;
  excessQuantity: number;
  storageLocation?: string;
  batchLotRef?: string;
}

export interface GoodsReceiptDto {
  id: string;
  grnNumber: string;
  purchaseOrder: { id: string; poNumber: string; status: PurchaseOrderStatus };
  supplier: { id: string; companyName: string };
  receivedDate: string;
  items: GoodsReceiptItemDto[];
  qualityInspection: {
    overallResult: QcResult;
    productGradeChecked?: string;
    moisturePercent?: number | null;
    brokenGrainPercent?: number | null;
    foreignMatterPercent?: number | null;
    packagingCondition?: string;
    customSpecs: Array<{ label: string; observed: string; passed: boolean }>;
    inspectorName?: string | null;
    inspectedAt?: string | null;
    notes?: string;
  };
  inspectionCompleted: boolean;
  inventoryPosted: boolean;
  attachmentDocumentIds: string[];
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface InventoryItemDto {
  id: string;
  lotCode: string;
  productId: string | null;
  productName: string;
  grade: string;
  category: 'rice' | 'soybean' | 'other';
  quantityAvailable: number;
  unit: string;
  storageLocation: string;
  batchLotRef: string;
  receivedDate: string;
  supplier: { id: string; companyName: string };
  purchaseOrder: { id: string; poNumber: string };
  goodsReceipt: { id: string; grnNumber: string };
  qcStatus: QcResult;
  notes?: string;
  createdAt: string;
}

export interface ProcurementDashboardKpis {
  totalSuppliers: number;
  activeSuppliers: number;
  pendingVerificationSuppliers: number;
  totalProcurementRequests: number;
  pendingPurchaseApprovals: number;
  openPurchaseOrders: number;
  goodsAwaitingInspection: number;
  expenditureByCurrency: Array<{
    currency: CurrencyCode;
    committedTotal: number;
    verifiedPaid: number;
    outstandingBalance: number;
    poCount: number;
  }>;
  supplierPerformance: Array<{
    supplierId: string;
    companyName: string;
    verifiedStatus: SupplierVerifiedStatus;
    totalPos: number;
    completedPos: number;
    inspectedGrns: number;
    passedQcCount: number;
    failedQcCount: number;
  }>;
}
