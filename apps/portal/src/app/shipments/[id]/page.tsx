'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  Anchor,
  ArrowLeft,
  CheckCircle2,
  Download,
  FileText,
  MapPin,
  Ship,
} from 'lucide-react';
import { ApiClientError, createApiClient } from '@jd/api-client';
import {
  DOCUMENT_CATEGORY_LABELS,
  SHIPMENT_STATUS_LABELS,
  type ShipmentDto,
  type ShipmentStatus,
} from '@jd/shared';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  EmptyState,
  LoadingState,
  useToast,
} from '@jd/ui';
import { PortalShell } from '@/components/PortalShell';
import {
  downloadPortalFile,
  formatBytes,
  formatDateShort,
  formatDateTime,
  SHIPMENT_STATUS_TONES,
} from '@/lib/portal-types';

const TRACKED_STAGES: readonly ShipmentStatus[] = [
  'scheduled',
  'stuffing',
  'gate_in',
  'departed',
  'in_transit',
  'arrived',
  'customs_cleared',
  'delivered',
];

function PortalShipmentDetailContent() {
  const params = useParams<{ id: string }>();
  const shipmentId = String(params.id);
  const { pushToast } = useToast();

  const [shipment, setShipment] = useState<ShipmentDto | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const api = createApiClient();
    api
      .request<ShipmentDto>(`/portal/shipments/${shipmentId}`, { cache: 'no-store' })
      .then(setShipment)
      .catch((err) =>
        pushToast({
          title: 'Shipment unavailable',
          message: err instanceof ApiClientError ? err.message : 'Unable to load shipment',
          tone: 'error',
        }),
      )
      .finally(() => setLoading(false));
  }, [pushToast, shipmentId]);

  if (loading) return <LoadingState label="Loading live shipment milestones..." />;
  if (!shipment) {
    return (
      <EmptyState
        title="Shipment not accessible"
        description="This shipment does not exist or belongs to another buyer account."
      />
    );
  }

  const activeRank = TRACKED_STAGES.indexOf(shipment.status);

  return (
    <div className="space-y-6">
      <div className="border-b border-jd-border pb-5">
        <Link
          href="/shipments"
          className="mb-2 inline-flex items-center gap-1.5 text-xs font-semibold text-jd-blue hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to My Shipments</span>
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="font-mono text-2xl font-extrabold text-jd-deep">
            {shipment.shipmentNumber}
          </h1>
          <Badge tone={SHIPMENT_STATUS_TONES[shipment.status]}>
            {SHIPMENT_STATUS_LABELS[shipment.status]}
          </Badge>
          <Link href={`/orders/${shipment.order.id}`}>
            <Badge tone="ice">Order: {shipment.order.orderNumber}</Badge>
          </Link>
        </div>
        <p className="mt-1 text-sm text-jd-muted">
          {shipment.portOfLoading} &rarr; {shipment.destinationPort}
          {shipment.shippingLine ? ` • Carrier: ${shipment.shippingLine}` : ''}
          {shipment.vesselName ? ` • Vessel: ${shipment.vesselName}` : ''}
          {shipment.billOfLadingNumber ? ` • B/L: ${shipment.billOfLadingNumber}` : ''}
        </p>
      </div>

      {/* Visual Milestone Stages */}
      <Card surface="dimensional">
        <CardHeader>
          <span className="flex items-center gap-2 font-extrabold text-jd-deep">
            <Ship className="h-4 w-4 text-jd-blue" />
            Export Transit Stage Progression
          </span>
        </CardHeader>
        <CardContent>
          <div className="grid gap-2 sm:grid-cols-4 lg:grid-cols-8">
            {TRACKED_STAGES.map((stage, idx) => {
              const reached = activeRank >= idx;
              return (
                <div
                  key={stage}
                  className={`rounded-xl border p-3 text-center text-[11px] font-bold transition-all ${
                    reached
                      ? 'border-jd-sky/60 bg-jd-ice text-jd-deep shadow-xs'
                      : 'border-jd-border bg-white text-jd-muted/70'
                  }`}
                >
                  <CheckCircle2
                    className={`mx-auto mb-1.5 h-4 w-4 ${
                      reached ? 'text-jd-blue' : 'text-jd-border'
                    }`}
                  />
                  <span>{SHIPMENT_STATUS_LABELS[stage]}</span>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-12">
        <Card surface="dimensional" className="lg:col-span-6">
          <CardHeader>
            <span className="flex items-center gap-2 font-extrabold text-jd-deep">
              <Anchor className="h-4 w-4 text-jd-blue" />
              Container, B/L &amp; Schedule Summary
            </span>
          </CardHeader>
          <CardContent className="grid gap-3 text-xs sm:grid-cols-2">
            <div>
              <span className="text-jd-muted">Port of Loading:</span>
              <p className="font-bold text-jd-deep">{shipment.portOfLoading}</p>
            </div>
            <div>
              <span className="text-jd-muted">Destination Port:</span>
              <p className="font-bold text-jd-deep">{shipment.destinationPort}</p>
            </div>
            <div>
              <span className="text-jd-muted">Container Numbers:</span>
              <p className="font-mono font-bold text-jd-deep">
                {shipment.containerNumbers.join(', ') || 'Pending Stuffing'}
              </p>
            </div>
            <div>
              <span className="text-jd-muted">Bill of Lading / Tracking:</span>
              <p className="font-mono font-bold text-jd-deep">
                {[shipment.billOfLadingNumber, shipment.trackingReference]
                  .filter(Boolean)
                  .join(' / ') || 'Pending Issuance'}
              </p>
            </div>
            <div>
              <span className="text-jd-muted">ETD / ETA:</span>
              <p className="font-bold text-jd-deep">
                {formatDateShort(shipment.estimatedDeparture)} &rarr;{' '}
                {formatDateShort(shipment.estimatedArrival)}
              </p>
            </div>
            <div>
              <span className="text-jd-muted">Weights &amp; Packages:</span>
              <p className="font-bold text-jd-deep">
                {shipment.packagesCount ?? '—'} pkgs &bull;{' '}
                {shipment.netWeightKg ? `${shipment.netWeightKg} kg net` : '—'}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card surface="dimensional" className="lg:col-span-6">
          <CardHeader>
            <span className="flex items-center gap-2 font-extrabold text-jd-deep">
              <FileText className="h-4 w-4 text-jd-blue" />
              Authorized Export Documents ({shipment.documents.length})
            </span>
          </CardHeader>
          <CardContent className="space-y-2.5 text-xs">
            {shipment.documents.length === 0 ? (
              <p className="text-jd-muted">
                No export documents have been authorized for buyer download yet.
              </p>
            ) : (
              shipment.documents.map((doc) => (
                <div
                  key={doc.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-jd-border bg-jd-ice/35 p-3"
                >
                  <div>
                    <p className="font-bold text-jd-deep">{doc.title}</p>
                    <p className="text-[11px] text-jd-muted">
                      {DOCUMENT_CATEGORY_LABELS[doc.category]} &bull; {formatBytes(doc.sizeBytes)}
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      downloadPortalFile(
                        `/portal/documents/${doc.id}/download`,
                        doc.originalFilename,
                      ).catch((err) =>
                        pushToast({
                          title: 'Download failed',
                          message: err instanceof Error ? err.message : 'Unable to download',
                          tone: 'error',
                        }),
                      )
                    }
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Download</span>
                  </Button>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Milestone Chronology */}
      <Card surface="dimensional">
        <CardHeader>
          <span className="font-extrabold text-jd-deep">Live Milestone Log</span>
        </CardHeader>
        <CardContent className="space-y-2.5">
          {[...shipment.milestones].reverse().map((m, idx) => (
            <div
              key={`${m.code}-${idx}`}
              className="flex flex-wrap items-start justify-between gap-2 rounded-2xl border border-jd-border bg-white p-3.5 text-xs"
            >
              <div>
                <p className="font-bold text-jd-deep">{m.title}</p>
                {m.location ? (
                  <p className="mt-0.5 flex items-center gap-1 text-jd-blue">
                    <MapPin className="h-3 w-3" /> {m.location}
                  </p>
                ) : null}
                {m.notes ? <p className="mt-0.5 text-jd-muted">{m.notes}</p> : null}
              </div>
              <span className="font-mono text-[11px] text-jd-muted">
                {formatDateTime(m.timestamp)}
              </span>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

export default function PortalShipmentDetailPage() {
  return (
    <PortalShell>
      <PortalShipmentDetailContent />
    </PortalShell>
  );
}
