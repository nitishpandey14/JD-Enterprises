'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  ClipboardList,
  Clock,
  PackageCheck,
  Plus,
  RefreshCw,
  Ship,
  XCircle,
} from 'lucide-react';
import { createApiClient, ApiClientError } from '@jd/api-client';
import {
  CURRENCIES,
  ORDER_STATUSES,
  ORDER_STATUS_LABELS,
  PERMISSIONS,
  type OrderDashboardKpis,
} from '@jd/shared';
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  EmptyState,
  Input,
  LoadingState,
  Select,
  useToast,
} from '@jd/ui';
import { useAdminAuth } from '@/lib/auth-context';
import type { AdminBuyerDto } from '@/lib/crm-types';
import { formatMoney } from '@/lib/rfq-quotation-types';

export default function OrdersDashboardPage() {
  const { hasPermission } = useAdminAuth();
  const { pushToast } = useToast();

  const [kpis, setKpis] = useState<OrderDashboardKpis | null>(null);
  const [buyers, setBuyers] = useState<AdminBuyerDto[]>([]);
  const [loading, setLoading] = useState(true);

  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [buyerId, setBuyerId] = useState('');
  const [product, setProduct] = useState('');
  const [country, setCountry] = useState('');
  const [currency, setCurrency] = useState('all');
  const [status, setStatus] = useState('all');

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const api = createApiClient();
      const qs = new URLSearchParams();
      if (dateFrom) qs.set('dateFrom', new Date(`${dateFrom}T00:00:00.000Z`).toISOString());
      if (dateTo) qs.set('dateTo', new Date(`${dateTo}T23:59:59.999Z`).toISOString());
      if (buyerId) qs.set('buyerId', buyerId);
      if (product.trim()) qs.set('product', product.trim());
      if (country.trim()) qs.set('country', country.trim());
      if (currency !== 'all') qs.set('currency', currency);
      if (status !== 'all') qs.set('status', status);

      const qStr = qs.toString() ? `?${qs.toString()}` : '';
      const [data, bRes] = await Promise.all([
        api.request<OrderDashboardKpis>(`/admin/orders/dashboard${qStr}`, {
          cache: 'no-store',
        }),
        api.requestPaginated<AdminBuyerDto[]>('/admin/crm/buyers?limit=100'),
      ]);
      setKpis(data);
      setBuyers(bRes.data);
    } catch (err) {
      pushToast({
        title: 'Orders dashboard failed',
        message: err instanceof ApiClientError ? err.message : 'Unable to fetch order KPIs',
        tone: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [buyerId, country, currency, dateFrom, dateTo, product, pushToast, status]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const maxStatus = kpis ? Math.max(1, ...kpis.byStatus.map((s) => s.count)) : 1;
  const maxCountry = kpis ? Math.max(1, ...kpis.byCountry.map((c) => c.count)) : 1;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <div className="flex items-center gap-2">
            <BarChart3 className="h-6 w-6 text-jd-blue" />
            <h1 className="text-2xl font-bold text-jd-navy">Orders Dashboard &amp; Execution KPIs</h1>
          </div>
          <p className="mt-1 text-sm text-jd-ink/75">
            Track confirmed export contracts, verified payment collection, procurement progress, and dispatch readiness.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link href="/orders">
            <Button variant="outline" size="sm">
              View All Orders
            </Button>
          </Link>
          {hasPermission(PERMISSIONS.ORDERS_WRITE) ? (
            <Link href="/orders/new">
              <Button size="sm">
                <Plus className="h-4 w-4" />
                <span>New Export Order</span>
              </Button>
            </Link>
          ) : null}
        </div>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
          <Input
            type="date"
            aria-label="Order date from"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
          />
          <Input
            type="date"
            aria-label="Order date to"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
          />
          <Select aria-label="Filter by buyer" value={buyerId} onChange={(e) => setBuyerId(e.target.value)}>
            <option value="">All Buyers</option>
            {buyers.map((b) => (
              <option key={b.id} value={b.id}>
                {b.companyName} ({b.country})
              </option>
            ))}
          </Select>
          <Input
            aria-label="Filter by product"
            placeholder="Product name or grade..."
            value={product}
            onChange={(e) => setProduct(e.target.value)}
          />
          <Input
            aria-label="Filter by country"
            placeholder="Destination country..."
            value={country}
            onChange={(e) => setCountry(e.target.value)}
          />
          <Select aria-label="Filter by currency" value={currency} onChange={(e) => setCurrency(e.target.value)}>
            <option value="all">All Currencies</option>
            {CURRENCIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </Select>
          <Select aria-label="Filter by status" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="all">All Order Statuses</option>
            {ORDER_STATUSES.map((st) => (
              <option key={st} value={st}>
                {ORDER_STATUS_LABELS[st]}
              </option>
            ))}
          </Select>
          <Button variant="outline" onClick={loadDashboard}>
            <RefreshCw className="h-4 w-4" />
            <span>Refresh</span>
          </Button>
        </CardContent>
      </Card>

      {loading || !kpis ? (
        <LoadingState label="Computing order analytics..." />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardContent className="p-5">
                <div className="flex items-center justify-between text-xs font-semibold text-jd-ink/65 uppercase">
                  <span>Total Orders</span>
                  <ClipboardList className="h-4 w-4 text-jd-blue" />
                </div>
                <p className="mt-2 text-3xl font-bold text-jd-navy">{kpis.totalOrders}</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-5">
                <div className="flex items-center justify-between text-xs font-semibold text-jd-ink/65 uppercase">
                  <span>Confirmed Orders</span>
                  <CheckCircle2 className="h-4 w-4 text-jd-blue" />
                </div>
                <p className="mt-2 text-3xl font-bold text-jd-blue">{kpis.confirmedOrders}</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-5">
                <div className="flex items-center justify-between text-xs font-semibold text-jd-ink/65 uppercase">
                  <span>Advance Pending</span>
                  <Clock className="h-4 w-4 text-jd-gold" />
                </div>
                <p className="mt-2 text-3xl font-bold text-jd-gold">{kpis.advancePendingOrders}</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-5">
                <div className="flex items-center justify-between text-xs font-semibold text-jd-ink/65 uppercase">
                  <span>Procurement / Inspection</span>
                  <PackageCheck className="h-4 w-4 text-jd-blue" />
                </div>
                <p className="mt-2 text-3xl font-bold text-jd-navy">{kpis.inExecutionOrders}</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-5">
                <div className="flex items-center justify-between text-xs font-semibold text-jd-ink/65 uppercase">
                  <span>Ready / In Transit / Delivered</span>
                  <Ship className="h-4 w-4 text-emerald-700" />
                </div>
                <p className="mt-2 text-3xl font-bold text-emerald-700">{kpis.readyForShipmentOrders}</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-5">
                <div className="flex items-center justify-between text-xs font-semibold text-jd-ink/65 uppercase">
                  <span>Completed Orders</span>
                  <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                </div>
                <p className="mt-2 text-3xl font-bold text-emerald-700">{kpis.completedOrders}</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-5">
                <div className="flex items-center justify-between text-xs font-semibold text-jd-ink/65 uppercase">
                  <span>On Hold</span>
                  <AlertTriangle className="h-4 w-4 text-amber-600" />
                </div>
                <p className="mt-2 text-3xl font-bold text-amber-700">{kpis.onHoldOrders}</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-5">
                <div className="flex items-center justify-between text-xs font-semibold text-jd-ink/65 uppercase">
                  <span>Cancelled</span>
                  <XCircle className="h-4 w-4 text-red-600" />
                </div>
                <p className="mt-2 text-3xl font-bold text-red-700">{kpis.cancelledOrders}</p>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <span className="font-bold text-jd-navy">Commercial Value &amp; Verified Payment Summary by Currency</span>
            </CardHeader>
            <CardContent>
              {kpis.totalValueByCurrency.length === 0 ? (
                <EmptyState
                  title="No active orders in range"
                  description="Convert an accepted quotation or create a manual export order to track currency totals."
                />
              ) : (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {kpis.totalValueByCurrency.map((row) => (
                    <div key={row.currency} className="rounded-lg border border-slate-200 bg-jd-bg p-4">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-jd-blue uppercase">{row.currency}</span>
                        <span className="text-xs text-jd-ink/70">{row.orderCount} order(s)</span>
                      </div>
                      <p className="mt-1 font-mono text-xl font-bold text-jd-navy">
                        {formatMoney(row.totalValue, row.currency)}
                      </p>
                      <div className="mt-2 space-y-0.5 text-xs">
                        <p className="text-emerald-700">
                          Verified Paid: <strong>{formatMoney(row.paidValue, row.currency)}</strong>
                        </p>
                        <p className="text-amber-700">
                          Outstanding: <strong>{formatMoney(row.outstandingValue, row.currency)}</strong>
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <span className="font-bold text-jd-navy">Orders by Lifecycle Status</span>
              </CardHeader>
              <CardContent className="space-y-2.5 text-xs">
                {kpis.byStatus.map((row) => (
                  <div key={row.status} className="space-y-1">
                    <div className="flex justify-between font-medium">
                      <span>{row.label}</span>
                      <span className="font-mono font-bold text-jd-navy">{row.count}</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-jd-blue"
                        style={{ width: `${Math.round((row.count / maxStatus) * 100)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <span className="font-bold text-jd-navy">Orders by Destination Country</span>
              </CardHeader>
              <CardContent className="space-y-2.5 text-xs">
                {kpis.byCountry.length === 0 ? (
                  <p className="text-jd-ink/65">No destination breakdown yet.</p>
                ) : (
                  kpis.byCountry.map((row) => (
                    <div key={row.country} className="space-y-1">
                      <div className="flex justify-between font-medium">
                        <span>{row.country}</span>
                        <span className="font-mono font-bold text-jd-navy">{row.count}</span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-jd-sky to-jd-blue"
                          style={{ width: `${Math.round((row.count / maxCountry) * 100)}%` }}
                        />
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
