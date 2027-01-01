import type {
  CurrencyCode,
  DocumentCategory,
  DocumentVisibility,
  IncotermCode,
  OrderStatus,
  ShipmentStatus,
} from '../constants/domain.js';

export const SHIPMENT_STATUS_LABELS: Record<ShipmentStatus, string> = {
  scheduled: 'Scheduled / Booked',
  stuffing: 'Container Stuffing',
  gate_in: 'Port Gate-In',
  departed: 'Vessel Departed',
  in_transit: 'In Transit',
  arrived: 'Arrived at POD',
  customs_cleared: 'Customs Cleared',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

export const SHIPMENT_TRANSITION_MAP: Record<ShipmentStatus, readonly ShipmentStatus[]> = {
  scheduled: ['stuffing', 'gate_in', 'departed', 'cancelled'],
  stuffing: ['gate_in', 'departed', 'scheduled', 'cancelled'],
  gate_in: ['departed', 'in_transit', 'cancelled'],
  departed: ['in_transit', 'arrived'],
  in_transit: ['arrived', 'customs_cleared'],
  arrived: ['customs_cleared', 'delivered'],
  customs_cleared: ['delivered'],
  delivered: [],
  cancelled: [],
};

export function isValidShipmentStatusTransition(
  from: ShipmentStatus,
  to: ShipmentStatus,
): boolean {
  if (from === to) return true;
  return SHIPMENT_TRANSITION_MAP[from]?.includes(to) ?? false;
}

export const DOCUMENT_CHECKLIST_STATUSES = [
  'pending',
  'draft',
  'submitted',
  'verified',
  'approved',
  'not_applicable',
] as const;
export type DocumentChecklistStatus = (typeof DOCUMENT_CHECKLIST_STATUSES)[number];

export const DOCUMENT_CHECKLIST_STATUS_LABELS: Record<DocumentChecklistStatus, string> = {
  pending: 'Pending',
  draft: 'Draft',
  submitted: 'Submitted',
  verified: 'Verified',
  approved: 'Approved',
  not_applicable: 'Not Applicable',
};

export const EXPORT_DOCUMENT_CATEGORIES: readonly DocumentCategory[] = [
  'commercial_invoice',
  'packing_list',
  'shipping_instructions',
  'bill_of_lading',
  'certificate_of_origin',
  'phytosanitary_certificate',
  'fumigation_certificate',
  'insurance_certificate',
  'quality_report',
  'order_confirmation',
  'proforma_invoice',
  'purchase_order',
  'compliance',
  'other',
] as const;

export const DOCUMENT_CATEGORY_LABELS: Record<DocumentCategory, string> = {
  order_confirmation: 'Order Confirmation',
  purchase_order: 'Purchase Order',
  purchase_order_pdf: 'Purchase Order PDF',
  proforma_invoice: 'Proforma Invoice',
  commercial_invoice: 'Commercial Invoice',
  packing_list: 'Packing List',
  shipping_instructions: 'Shipping Instructions (SI)',
  bill_of_lading: 'Bill of Lading (B/L)',
  certificate_of_origin: 'Certificate of Origin',
  phytosanitary_certificate: 'Phytosanitary Certificate',
  fumigation_certificate: 'Fumigation Certificate',
  insurance_certificate: 'Marine Insurance Certificate',
  quotation_pdf: 'Quotation PDF',
  supplier_quote: 'Supplier Quotation',
  quality_report: 'Quality Inspection Report',
  supplier_compliance: 'Supplier Compliance Doc',
  goods_receipt: 'Goods Receipt Doc',
  product_image: 'Product Image',
  compliance: 'Compliance Document',
  other: 'Supporting Document',
};

export interface ExportChecklistTemplateItem {
  code: string;
  label: string;
  category: DocumentCategory;
  description?: string;
  required: boolean;
  enabled: boolean;
  buyerVisibleByDefault: boolean;
  sortOrder: number;
}

export const DEFAULT_EXPORT_CHECKLIST: readonly ExportChecklistTemplateItem[] = [
  {
    code: 'commercial_invoice',
    label: 'Commercial Invoice',
    category: 'commercial_invoice',
    description: 'Finalized commercial invoice matching order commercial snapshot.',
    required: true,
    enabled: true,
    buyerVisibleByDefault: true,
    sortOrder: 1,
  },
  {
    code: 'packing_list',
    label: 'Packing List',
    category: 'packing_list',
    description: 'Package breakdown, marks, container/seal mapping, net & gross weights.',
    required: true,
    enabled: true,
    buyerVisibleByDefault: true,
    sortOrder: 2,
  },
  {
    code: 'shipping_instructions',
    label: 'Shipping Instructions (SI)',
    category: 'shipping_instructions',
    description: 'Shipper, consignee, notify party, and B/L issuance instructions.',
    required: true,
    enabled: true,
    buyerVisibleByDefault: false,
    sortOrder: 3,
  },
  {
    code: 'bill_of_lading',
    label: 'Bill of Lading (B/L)',
    category: 'bill_of_lading',
    description: 'Carrier ocean/air transport document issued after vessel departure.',
    required: true,
    enabled: true,
    buyerVisibleByDefault: true,
    sortOrder: 4,
  },
  {
    code: 'phytosanitary_certificate',
    label: 'Phytosanitary Certificate',
    category: 'phytosanitary_certificate',
    description: 'Agricultural quarantine & inspection clearance for export grain.',
    required: true,
    enabled: true,
    buyerVisibleByDefault: true,
    sortOrder: 5,
  },
  {
    code: 'certificate_of_origin',
    label: 'Certificate of Origin',
    category: 'certificate_of_origin',
    description: 'Country of origin attestation for destination customs clearance.',
    required: true,
    enabled: true,
    buyerVisibleByDefault: true,
    sortOrder: 6,
  },
  {
    code: 'quality_report',
    label: 'Pre-Shipment Quality Certificate',
    category: 'quality_report',
    description: 'Batch/lot moisture, broken grain, and purity inspection record.',
    required: false,
    enabled: true,
    buyerVisibleByDefault: true,
    sortOrder: 7,
  },
] as const;

export interface ExportChecklistConfigDto {
  items: ExportChecklistTemplateItem[];
  updatedAt: string;
}

export interface ShipmentMilestoneDto {
  code: string;
  title: string;
  location?: string;
  timestamp: string;
  notes?: string;
  updatedByUserId?: string | null;
  updatedByName?: string | null;
}

export interface ShipmentChecklistItemDto {
  code: string;
  label: string;
  category: DocumentCategory;
  required: boolean;
  status: DocumentChecklistStatus;
  documentId: string | null;
  documentTitle?: string | null;
  notes?: string;
  updatedByName?: string | null;
  updatedAt?: string | null;
}

export interface ShipmentDocumentDto {
  id: string;
  title: string;
  category: DocumentCategory;
  visibility: DocumentVisibility;
  checklistStatus: DocumentChecklistStatus;
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
}

export interface ShipmentNoteDto {
  authorId: string;
  authorName: string;
  note: string;
  createdAt: string;
}

export interface ShipmentActivityDto {
  eventType: string;
  summary: string;
  actorUserId?: string | null;
  actorName?: string | null;
  actorEmail?: string | null;
  createdAt: string;
}

export interface ShipmentDto {
  id: string;
  shipmentNumber: string;
  order: {
    id: string;
    orderNumber: string;
    orderStatus: OrderStatus;
    totalAmount: number;
    currency: CurrencyCode;
    incoterm: IncotermCode;
  };
  buyer: {
    id: string;
    companyName: string;
    country: string;
    primaryEmail: string;
  };
  portOfLoading: string;
  destinationPort: string;
  destinationCountry?: string;
  incoterm?: IncotermCode;
  shippingLine?: string;
  vesselName?: string;
  voyageNumber?: string;
  bookingReference?: string;
  containerType?: string;
  containerNumbers: string[];
  sealNumbers: string[];
  billOfLadingNumber?: string;
  trackingReference?: string;
  packagesCount: number | null;
  netWeightKg: number | null;
  grossWeightKg: number | null;
  commercialInvoiceNumber?: string;
  packingListNumber?: string;
  shippingInstructionsNotes?: string;
  estimatedDeparture: string | null;
  actualDeparture: string | null;
  estimatedArrival: string | null;
  actualArrival: string | null;
  deliveredAt: string | null;
  status: ShipmentStatus;
  milestones: ShipmentMilestoneDto[];
  checklist: ShipmentChecklistItemDto[];
  documents: ShipmentDocumentDto[];
  internalNotes: ShipmentNoteDto[];
  activities: ShipmentActivityDto[];
  createdAt: string;
  updatedAt: string;
}

export interface ShipmentDashboardKpis {
  totalShipments: number;
  scheduledCount: number;
  inTransitCount: number;
  customsClearedCount: number;
  deliveredCount: number;
  totalDocuments: number;
  buyerAuthorizedDocuments: number;
  pendingRequiredChecklistCount: number;
  byStatus: Array<{ status: ShipmentStatus; count: number }>;
  byCorridor: Array<{ corridor: string; count: number }>;
}

export interface ExportDocumentCenterItemDto {
  id: string;
  title: string;
  category: DocumentCategory;
  visibility: DocumentVisibility;
  checklistStatus: DocumentChecklistStatus;
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
  buyer: { id: string; companyName: string } | null;
  order: { id: string; orderNumber: string } | null;
  shipment: { id: string; shipmentNumber: string } | null;
  rfqId?: string | null;
  quotationId?: string | null;
  createdAt: string;
  updatedAt: string;
}
