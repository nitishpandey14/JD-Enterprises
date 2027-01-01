'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Anchor,
  Download,
  FileCheck2,
  FolderKanban,
  Plus,
  Search,
  Ship,
  Truck,
} from 'lucide-react';
import { ApiClientError, createApiClient } from '@jd/api-client';
import {
  SHIPMENT_STATUS_LABELS,
  SHIPMENT_STATUSES,
  type ShipmentDashboardKpis,
  type ShipmentDto,
} from '@jd/shared';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  DonutBreakdownChart,
  EmptyState,
  HorizontalMetricBar,
  Input,
  KpiStatCard,
  LoadingState,
  Select,
  useToast,
} from '@jd/ui';
import {
  downloadAdminBinary,
  formatDateShort,
  formatShipmentStatus,
  SHIPMENT_STATUS_TONES,
} from '@/lib/shipment-types';

export default function AdminShipmentsPage() {
  const { pushToast } = useToast();
  const [kpis, setKpis] = useState<ShipmentDashboardKpis | null>(null);
  const [shipments, setShipments] = useState<ShipmentDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const api = createApiClient();
      const params = new URLSearchParams({ limit: '50', status: statusFilter });
      if (search.trim()) params.set('search', search.trim());

      const [dash, list] = await Promise.all([
        api.request<ShipmentDashboardKpis>('/admin/shipments/dashboard', { cache: 'no-store' }),
        api.requestPaginated<ShipmentDto[]>(`/admin/shipments?${params.toString()}`, {
          cache: 'no-store',
        }),
      ]);
      setKpis(dash);
      setShipments(list.data);
    } catch (err) {
      pushToast({
        title: 'Unable to load shipments',
        message: err instanceof ApiClientError ? err.message : 'Service unavailable',
        tone: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [pushToast, search, statusFilter]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function handleExportCsv() {
    try {
      const params = new URLSearchParams({ status: statusFilter });
      if (search.trim()) params.set('search', search.trim());
      await downloadAdminBinary(
        `/admin/shipments/export?${params.toString()}`,
        'jd-enterprises-shipments.csv',
      );
      pushToast({ title: 'Shipment CSV Exported', tone: 'success' });
    } catch (err) {
      pushToast({
        title: 'CSV Export Failed',
        message: err instanceof Error ? err.message : 'Unable to export shipments',
        tone: 'error',
      });
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-jd-border pb-5">
        <div>
          <p className="text-[11px] font-bold tracking-[0.16em] text-jd-blue uppercase">
            International Logistics &amp; Customs Control
          </p>
          <h1 className="mt-1 text-2xl font-extrabold text-jd-deep">
            Shipments &amp; Export Documentation Dashboard
          </h1>
          <p className="mt-1 text-sm text-jd-muted">
            Monitor POL/POD container movements, vessel schedules, B/L references, milestone
            updates, and export documentary compliance.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button type="button" variant="outline" size="sm" onClick={handleExportCsv}>
            <Download className="h-3.5 w-3.5" />
            <span>Export CSV</span>
          </Button>
          <Link href="/documents">
            <Button type="button" variant="outline" size="sm">
              <FolderKanban className="h-3.5 w-3.5" />
              <span>Export Docs Vault</span>
            </Button>
          </Link>
          <Link href="/shipments/new">
            <Button size="sm">
              <Plus className="h-3.5 w-3.5" />
              <span>Schedule Shipment</span>
            </Button>
          </Link>
        </div>
      </div>

      {kpis ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <KpiStatCard
              label="Total Shipments"
              value={kpis.totalShipments}
              hint={`${kpis.scheduledCount} pre-sail • ${kpis.customsClearedCount} customs cleared`}
              icon={<Ship className="h-5 w-5" />}
              accent="blue"
            />
            <KpiStatCard
              label="In Transit / At POD"
              value={kpis.inTransitCount}
              hint="Active vessel & port legs"
              icon={<Anchor className="h-5 w-5" />}
              accent="sky"
            />
            <KpiStatCard
              label="Delivered Contracts"
              value={kpis.deliveredCount}
              hint="Completed physical deliveries"
              icon={<Truck className="h-5 w-5" />}
              accent="ice"
            />
            <KpiStatCard
              label="Export Documents"
              value={kpis.totalDocuments}
              hint={`${kpis.buyerAuthorizedDocuments} buyer-shared • ${kpis.pendingRequiredChecklistCount} checklist pending`}
              icon={<FileCheck2 className="h-5 w-5" />}
              accent="deep"
            />
          </div>

          <div className="grid gap-6 lg:grid-cols-12">
            <Card surface="dimensional" className="lg:col-span-5">
              <CardHeader>
                <h2 className="font-extrabold text-jd-deep">Shipment Lifecycle Mix</h2>
              </CardHeader>
              <CardContent>
                <DonutBreakdownChart
                  centerValue={kpis.totalShipments}
                  centerLabel="Shipments"
                  segments={[
                    { label: 'Pre-Departure / Gate-In', value: kpis.scheduledCount, color: '#78B9EA' },
                    { label: 'Ocean Transit / Arrived', value: kpis.inTransitCount, color: '#287DB8' },
                    { label: 'Customs Cleared', value: kpis.customsClearedCount, color: '#4A99D3' },
                    { label: 'Delivered', value: kpis.deliveredCount, color: '#174C75' },
                  ]}
                />
              </CardContent>
            </Card>

            <Card surface="dimensional" className="lg:col-span-7">
              <CardHeader className="flex items-center justify-between">
                <h2 className="font-extrabold text-jd-deep">Active Trade Corridors (POL &rarr; POD)</h2>
                <Link
                  href="/documents/checklist"
                  className="text-xs font-bold text-jd-blue hover:underline"
                >
                  Configure Export Checklist &rarr;
                </Link>
              </CardHeader>
              <CardContent className="space-y-4">
                {kpis.byCorridor.length === 0 ? (
                  <p className="text-xs text-jd-muted">
                    Schedule a shipment from any confirmed order to populate corridor analytics.
                  </p>
                ) : (
                  kpis.byCorridor.map((c) => (
                    <HorizontalMetricBar
                      key={c.corridor}
                      label={c.corridor}
                      count={c.count}
                      max={Math.max(1, kpis.totalShipments)}
                    />
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        </>
      ) : null}

      <Card surface="dimensional">
        <CardContent className="flex flex-wrap items-center gap-4 p-4">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-jd-muted" />
            <Input
              aria-label="Search shipments"
              placeholder="Search shipment #, container, vessel, B/L, port..."
              className="pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="w-56">
            <Select
              aria-label="Filter shipment status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="all">All Shipment Statuses</option>
              {SHIPMENT_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {SHIPMENT_STATUS_LABELS[s]}
                </option>
              ))}
            </Select>
          </div>
        </CardContent>
      </Card>

      {loading ? (
        <LoadingState label="Loading export shipments..." />
      ) : shipments.length === 0 ? (
        <EmptyState
          title="No shipments match your criteria"
          description="Schedule your first export shipment directly from a confirmed order or via the Schedule Shipment button."
          action={
            <Link href="/shipments/new">
              <Button size="sm">Schedule Shipment</Button>
            </Link>
          }
        />
      ) : (
        <div className="space-y-4">
          {shipments.map((sh) => {
            const doneChecklist = sh.checklist.filter(
              (c) => c.status === 'verified' || c.status === 'approved',
            ).length;
            return (
              <Card key={sh.id} surface="dimensional" className="transition-shadow hover:shadow-floating">
                <CardContent className="flex flex-col gap-4 p-5 lg:flex-row lg:items-center lg:justify-between">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <Link
                        href={`/shipments/${sh.id}`}
                        className="font-mono text-base font-extrabold text-jd-blue hover:underline"
                      >
                        {sh.shipmentNumber}
                      </Link>
                      <Badge tone={SHIPMENT_STATUS_TONES[sh.status]}>
                        {formatShipmentStatus(sh.status)}
                      </Badge>
                      <Badge tone="ice">
                        Order: {sh.order.orderNumber}
                      </Badge>
                      {sh.billOfLadingNumber ? (
                        <Badge tone="neutral">B/L: {sh.billOfLadingNumber}</Badge>
                      ) : null}
                    </div>
                    <p className="text-sm font-bold text-jd-deep">
                      {sh.buyer.companyName} ({sh.buyer.country})
                    </p>
                    <p className="text-xs text-jd-muted">
                      Routing: <strong className="text-jd-deep">{sh.portOfLoading}</strong> &rarr;{' '}
                      <strong className="text-jd-deep">{sh.destinationPort}</strong>
                      {sh.vesselName ? ` • Vessel: ${sh.vesselName}` : ''}
                      {sh.containerNumbers.length > 0
                        ? ` • Containers: ${sh.containerNumbers.join(', ')}`
                        : ''}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 border-t border-jd-border/70 pt-3 lg:border-t-0 lg:pt-0">
                    <div className="text-left text-xs lg:text-right">
                      <p className="text-jd-muted">
                        ETD: <strong className="text-jd-deep">{formatDateShort(sh.estimatedDeparture)}</strong>{' '}
                        &bull; ETA:{' '}
                        <strong className="text-jd-deep">{formatDateShort(sh.estimatedArrival)}</strong>
                      </p>
                      <p className="mt-0.5 text-jd-muted">
                        Export Checklist:{' '}
                        <strong className="text-jd-blue">
                          {doneChecklist} / {sh.checklist.length} Verified
                        </strong>{' '}
                        &bull; {sh.documents.length} Doc(s)
                      </p>
                    </div>
                    <Link href={`/shipments/${sh.id}`}>
                      <Button size="sm">Manage &amp; Docs</Button>
                    </Link>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
