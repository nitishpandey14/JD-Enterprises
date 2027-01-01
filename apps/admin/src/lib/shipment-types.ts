import {
  DOCUMENT_CHECKLIST_STATUS_LABELS,
  SHIPMENT_STATUS_LABELS,
  type DocumentChecklistStatus,
  type ShipmentStatus,
} from '@jd/shared';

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

export const CHECKLIST_STATUS_TONES: Record<
  DocumentChecklistStatus,
  'neutral' | 'blue' | 'gold' | 'success' | 'warning' | 'danger' | 'ice'
> = {
  pending: 'warning',
  draft: 'neutral',
  submitted: 'blue',
  verified: 'ice',
  approved: 'success',
  not_applicable: 'neutral',
};

export function formatShipmentStatus(status: ShipmentStatus): string {
  return SHIPMENT_STATUS_LABELS[status] ?? status;
}

export function formatChecklistStatus(status: DocumentChecklistStatus): string {
  return DOCUMENT_CHECKLIST_STATUS_LABELS[status] ?? status;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatDateShort(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', { year: 'numeric', month: 'short', day: 'numeric' });
}

export function formatDateTime(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export async function downloadAdminBinary(apiPath: string, fallbackFilename: string): Promise<void> {
  const apiUrl = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1').replace(
    /\/+$/,
    '',
  );
  const res = await fetch(`${apiUrl}${apiPath}`, {
    method: 'GET',
    credentials: 'include',
  });
  if (!res.ok) {
    throw new Error(`Download failed (HTTP ${res.status})`);
  }
  const blob = await res.blob();
  const disp = res.headers.get('content-disposition') ?? '';
  const match = disp.match(/filename="?([^"]+)"?/i);
  const filename = match?.[1] || fallbackFilename;
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
