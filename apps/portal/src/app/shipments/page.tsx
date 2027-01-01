'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Anchor, ArrowRight, Ship } from 'lucide-react';
import { ApiClientError, createApiClient } from '@jd/api-client';
import { SHIPMENT_STATUS_LABELS, type ShipmentDto } from '@jd/shared';
import {
  Badge,
  Button,
  Card,
  CardContent,
  EmptyState,
  LoadingState,
  useToast,
} from '@jd/ui';
import { PortalShell } from '@/components/PortalShell';
import { formatDateShort, SHIPMENT_STATUS_TONES } from '@/lib/portal-types';

function PortalShipmentsContent() {
  const { pushToast } = useToast();
  const [shipments, setShipments] = useState<ShipmentDto[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const api = createApiClient();
    api
      .requestPaginated<ShipmentDto[]>('/portal/shipments?limit=50', { cache: 'no-store' })
      .then((res) => setShipments(res.data))
      .catch((err) =>
        pushToast({
          title: 'Unable to load shipments',
          message: err instanceof ApiClientError ? err.message : 'Service unavailable',
          tone: 'error',
        }),
      )
      .finally(() => setLoading(false));
  }, [pushToast]);

  return (
    <div className="space-y-6">
      <div className="border-b border-jd-border pb-5">
        <div className="flex items-center gap-2">
          <Ship className="h-6 w-6 text-jd-blue" />
          <h1 className="text-2xl font-extrabold text-jd-deep">
            My Shipments &amp; Vessel Tracking
          </h1>
        </div>
        <p className="mt-1 text-sm text-jd-muted">
          Track active container loadings, vessel departures, B/L references, and authorized
          shipping documents strictly for your buyer account.
        </p>
      </div>

      {loading ? (
        <LoadingState label="Loading your export shipments..." />
      ) : shipments.length === 0 ? (
        <EmptyState
          title="No scheduled shipments yet"
          description="Once JD Enterprises schedules ocean or inland transit for one of your confirmed orders, live vessel & milestone details will appear here."
        />
      ) : (
        <div className="space-y-4">
          {shipments.map((sh) => (
            <Card key={sh.id} surface="dimensional">
              <CardContent className="flex flex-col gap-4 p-5 lg:flex-row lg:items-center lg:justify-between">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <Link
                      href={`/shipments/${sh.id}`}
                      className="font-mono text-base font-extrabold text-jd-blue hover:underline"
                    >
                      {sh.shipmentNumber}
                    </Link>
                    <Badge tone={SHIPMENT_STATUS_TONES[sh.status]}>
                      {SHIPMENT_STATUS_LABELS[sh.status]}
                    </Badge>
                    <Badge tone="ice">Order: {sh.order.orderNumber}</Badge>
                    {sh.billOfLadingNumber ? (
                      <Badge tone="neutral">B/L: {sh.billOfLadingNumber}</Badge>
                    ) : null}
                  </div>
                  <p className="flex items-center gap-1.5 text-sm font-bold text-jd-deep">
                    <Anchor className="h-3.5 w-3.5 text-jd-blue" />
                    {sh.portOfLoading} &rarr; {sh.destinationPort}
                  </p>
                  <p className="text-xs text-jd-muted">
                    {sh.vesselName ? `Vessel: ${sh.vesselName} • ` : ''}
                    {sh.containerNumbers.length > 0
                      ? `Containers: ${sh.containerNumbers.join(', ')} • `
                      : ''}
                    ETD: {formatDateShort(sh.estimatedDeparture)} &bull; ETA:{' '}
                    {formatDateShort(sh.estimatedArrival)}
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <span className="text-xs font-semibold text-jd-blue">
                    {sh.documents.length} Authorized Doc(s)
                  </span>
                  <Link href={`/shipments/${sh.id}`}>
                    <Button size="sm">
                      <span>Track Milestones &amp; Docs</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                  </Link>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

export default function PortalShipmentsPage() {
  return (
    <PortalShell>
      <PortalShipmentsContent />
    </PortalShell>
  );
}
