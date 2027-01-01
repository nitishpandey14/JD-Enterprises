import type { CurrencyCode, QuotationStatus, RfqStatus } from '@jd/shared';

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
  sent: 'Sent',
  revised: 'Revised (Sent)',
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

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export async function downloadAuthenticatedPdf(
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
    let message = `PDF download failed (${res.status})`;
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
