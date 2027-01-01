import type {
  CurrencyCode,
  DocumentCategory,
  DocumentVisibility,
  IncotermCode,
  OrderStatus,
  PaymentStatus,
  PaymentType,
} from '../constants/domain.js';

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  draft: 'Draft',
  pending_confirmation: 'Pending Confirmation',
  confirmed: 'Confirmed',
  advance_payment_pending: 'Advance Payment Pending',
  payment_partially_received: 'Payment Partially Received',
  procurement_in_progress: 'Procurement in Progress',
  quality_inspection: 'Quality Inspection',
  ready_for_shipment: 'Ready for Shipment',
  shipment_in_progress: 'Shipment in Progress',
  delivered: 'Delivered',
  completed: 'Completed',
  on_hold: 'On Hold',
  cancelled: 'Cancelled',
};

export const ORDER_TRANSITION_MAP: Record<OrderStatus, readonly OrderStatus[]> = {
  draft: ['pending_confirmation', 'confirmed', 'on_hold', 'cancelled'],
  pending_confirmation: ['confirmed', 'advance_payment_pending', 'on_hold', 'cancelled'],
  confirmed: [
    'advance_payment_pending',
    'payment_partially_received',
    'procurement_in_progress',
    'on_hold',
    'cancelled',
  ],
  advance_payment_pending: [
    'payment_partially_received',
    'procurement_in_progress',
    'on_hold',
    'cancelled',
  ],
  payment_partially_received: [
    'procurement_in_progress',
    'quality_inspection',
    'ready_for_shipment',
    'on_hold',
    'cancelled',
  ],
  procurement_in_progress: ['quality_inspection', 'ready_for_shipment', 'on_hold', 'cancelled'],
  quality_inspection: ['procurement_in_progress', 'ready_for_shipment', 'on_hold', 'cancelled'],
  ready_for_shipment: ['shipment_in_progress', 'on_hold', 'cancelled'],
  shipment_in_progress: ['delivered', 'on_hold'],
  delivered: ['completed', 'on_hold'],
  completed: [],
  on_hold: [
    'pending_confirmation',
    'confirmed',
    'advance_payment_pending',
    'payment_partially_received',
    'procurement_in_progress',
    'quality_inspection',
    'ready_for_shipment',
    'shipment_in_progress',
    'delivered',
    'cancelled',
  ],
  cancelled: [],
};

export function isValidOrderStatusTransition(from: OrderStatus, to: OrderStatus): boolean {
  if (from === to) return true;
  return ORDER_TRANSITION_MAP[from]?.includes(to) ?? false;
}

export interface OrderChargeLineDto {
  label: string;
  amount: number;
}

export interface OrderLineItemDto {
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

export interface OrderCommercialSnapshotDto {
  quoteNumber: string | null;
  acceptedRevisionNumber: number | null;
  capturedAt: string;
  items: OrderLineItemDto[];
  subtotal: number;
  packagingCharges: number;
  freightCharges: number;
  insuranceCharges: number;
  otherCharges: OrderChargeLineDto[];
  chargesTotal: number;
  totalAmount: number;
  currency: CurrencyCode;
  incoterm: IncotermCode;
  portOfLoading: string;
  destinationPort: string;
  destinationCountry?: string;
  paymentTerms: string;
  deliveryTerms?: string;
}

export interface OrderStatusHistoryDto {
  previousStatus?: OrderStatus | null;
  status: OrderStatus;
  note?: string;
  changedByUserId: string | null;
  changedByName: string;
  changedAt: string;
}

export interface OrderInternalNoteDto {
  authorId: string;
  authorName: string;
  note: string;
  createdAt: string;
}

export interface OrderDocumentRefDto {
  id: string;
  title: string;
  category: DocumentCategory;
  visibility: DocumentVisibility;
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
}

export interface OrderPaymentRecordDto {
  id: string;
  invoiceNumber: string | null;
  type: PaymentType;
  currency: CurrencyCode;
  amount: number;
  paidAmount: number;
  dueDate: string | null;
  paidAt: string | null;
  method?: string;
  reference?: string;
  status: PaymentStatus;
  verified: boolean;
  verifiedByName?: string | null;
  verifiedAt?: string | null;
  notes?: string;
  createdAt: string;
}

export interface OrderPaymentSummaryDto {
  totalOrderValue: number;
  totalPaid: number;
  outstandingAmount: number;
  paymentStatus: PaymentStatus;
  verifiedPaymentCount: number;
  lastPaymentAt: string | null;
}

export interface OrderActivityDto {
  id: string;
  eventType: string;
  summary: string;
  actorUserId: string | null;
  actorName: string | null;
  actorEmail: string | null;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

export interface OrderDto {
  id: string;
  orderNumber: string;
  source: 'quotation_conversion' | 'manual_admin';
  orderDate: string;
  expectedDeliveryDate: string | null;
  buyer: {
    id: string;
    companyName: string;
    primaryEmail: string;
    country: string;
    phone?: string;
    address?: string;
    city?: string;
  };
  quotation: {
    id: string;
    quoteNumber: string;
    revisionNumber: number;
  } | null;
  rfq: {
    id: string;
    rfqNumber: string;
  } | null;
  enquiry: {
    id: string;
    referenceCode: string;
  } | null;
  commercialSnapshot: OrderCommercialSnapshotDto;
  items: OrderLineItemDto[];
  subtotal: number;
  packagingCharges: number;
  freightCharges: number;
  insuranceCharges: number;
  otherCharges: OrderChargeLineDto[];
  chargesTotal: number;
  totalAmount: number;
  currency: CurrencyCode;
  incoterm: IncotermCode;
  portOfLoading: string;
  destinationPort: string;
  destinationCountry: string;
  paymentTerms: string;
  deliveryTerms?: string;
  poReference?: string;
  proformaInvoiceRef?: string;
  invoiceReference?: string;
  paymentStatus: PaymentStatus;
  orderStatus: OrderStatus;
  paymentSummary: OrderPaymentSummaryDto;
  payments?: OrderPaymentRecordDto[];
  assignedTo: {
    id: string;
    fullName: string;
    email: string;
  } | null;
  pdfDocumentId: string | null;
  documents: OrderDocumentRefDto[];
  internalNotes: OrderInternalNoteDto[];
  statusHistory: OrderStatusHistoryDto[];
  activities: OrderActivityDto[];
  confirmedAt: string | null;
  deliveredAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
  cancellationReason?: string;
  createdAt: string;
  updatedAt: string;
}

export interface OrderDashboardKpis {
  totalOrders: number;
  confirmedOrders: number;
  advancePendingOrders: number;
  inExecutionOrders: number;
  readyForShipmentOrders: number;
  completedOrders: number;
  onHoldOrders: number;
  cancelledOrders: number;
  totalValueByCurrency: Array<{
    currency: CurrencyCode;
    totalValue: number;
    paidValue: number;
    outstandingValue: number;
    orderCount: number;
  }>;
  byStatus: Array<{ status: OrderStatus; label: string; count: number }>;
  byCountry: Array<{ country: string; count: number }>;
}
