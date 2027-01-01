import type {
  CurrencyCode,
  DocumentCategory,
  OrderStatus,
  PaymentStatus,
  PaymentType,
  QuotationStatus,
  RfqStatus,
  ShipmentStatus,
} from '@jd/shared';

export const RFQ_STATUS_LABELS: Record<RfqStatus, string> = {
  draft: 'Draft',
  submitted: 'Submitted',
  under_review: 'Under Review',
  clarification_required: 'Clarification Required',
  quotation_in_progress: 'Quotation in Progress',
  quoted: 'Quoted',
  accepted: 'Accepted',
  rejected: 'Rejected',
  cancelled: 'Cancelled',
  expired: 'Expired',
};

export const RFQ_STATUS_TONES: Record<
  RfqStatus,
  'neutral' | 'blue' | 'gold' | 'success' | 'warning' | 'danger'
> = {
  draft: 'neutral',
  submitted: 'blue',
  under_review: 'warning',
  clarification_required: 'warning',
  quotation_in_progress: 'gold',
  quoted: 'blue',
  accepted: 'success',
  rejected: 'danger',
  cancelled: 'neutral',
  expired: 'danger',
};

export const QUOTATION_STATUS_LABELS: Record<QuotationStatus, string> = {
  draft: 'Draft',
  sent: 'Awaiting Response',
  revised: 'Revised Offer',
  clarification_required: 'Clarification Requested',
  accepted: 'Accepted',
  rejected: 'Rejected',
  expired: 'Expired',
  cancelled: 'Cancelled',
};

export const QUOTATION_STATUS_TONES: Record<
  QuotationStatus,
  'neutral' | 'blue' | 'gold' | 'success' | 'warning' | 'danger'
> = {
  draft: 'neutral',
  sent: 'blue',
  revised: 'gold',
  clarification_required: 'warning',
  accepted: 'success',
  rejected: 'danger',
  expired: 'danger',
  cancelled: 'neutral',
};

export function formatMoney(amount: number, currency: CurrencyCode): string {
  return `${currency} ${amount.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatDateShort(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateTime(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

export async function downloadPortalFile(
  apiPath: string,
  fallbackFilename: string,
): Promise<void> {
  const baseUrl = (
    process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1'
  ).replace(/\/+$/, '');
  const res = await fetch(`${baseUrl}${apiPath}`, {
    method: 'GET',
    credentials: 'include',
  });
  if (!res.ok) {
    let message = `Download failed (${res.status})`;
    try {
      const json = (await res.json()) as { error?: { message?: string } };
      if (json?.error?.message) message = json.error.message;
    } catch {
      // ignore non-json
    }
    throw new Error(message);
  }
  const blob = await res.blob();
  const disp = res.headers.get('content-disposition') ?? '';
  const match = /filename="?([^";]+)"?/i.exec(disp);
  const filename = match?.[1] || fallbackFilename;
  const objUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = objUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(objUrl), 1000);
}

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

export const SHIPMENT_STATUS_TONES: Record<
  ShipmentStatus,
  'neutral' | 'blue' | 'gold' | 'success' | 'warning' | 'danger' | 'ice'
> = {
  scheduled: 'ice',
  stuffing: 'blue',
  gate_in: 'blue',
  departed: 'blue',
  in_transit: 'blue',
  arrived: 'warning',
  customs_cleared: 'gold',
  delivered: 'success',
  cancelled: 'danger',
};

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
