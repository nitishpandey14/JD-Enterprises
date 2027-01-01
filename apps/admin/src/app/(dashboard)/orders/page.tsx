'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  BarChart3,
  ClipboardList,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Plus,
  Search,
} from 'lucide-react';
import { createApiClient, ApiClientError } from '@jd/api-client';
import {
  CURRENCIES,
  ORDER_STATUSES,
  ORDER_STATUS_LABELS,
  PAYMENT_STATUSES,
  PERMISSIONS,
  type OrderDto,
} from '@jd/shared';
import {
  Badge,
  Button,
  Card,
  CardContent,
  EmptyState,
  Input,
  LoadingState,
  Select,
  useToast,
} from '@jd/ui';
import { useAdminAuth } from '@/lib/auth-context';
import { formatDateShort } from '@/lib/crm-types';
import { downloadAuthenticatedPdf, formatMoney } from '@/lib/rfq-quotation-types';
import {
  ORDER_STATUS_TONES,
  PAYMENT_STATUS_LABELS,
  PAYMENT_STATUS_TONES,
} from '@/lib/order-types';

export default function AdminOrdersListPage() {
  const { hasPermission } = useAdminAuth();
  const { pushToast } = useToast();
  const canWrite = hasPermission(PERMISSIONS.ORDERS_WRITE);
  const canExport = hasPermission(PERMISSIONS.ORDERS_EXPORT);

  const [orders, setOrders] = useState<OrderDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [paymentStatus, setPaymentStatus] = useState('all');
  const [currency, setCurrency] = useState('all');
  const [country, setCountry] = useState('');
  const [total, setTotal] = useState(0);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    try {
      const api = createApiClient();
      const qs = new URLSearchParams({ limit: '50' });
      if (status !== 'all') qs.set('status', status);
      if (paymentStatus !== 'all') qs.set('paymentStatus', paymentStatus);
      if (currency !== 'all') qs.set('currency', currency);
      if (country.trim()) qs.set('country', country.trim());
      if (search.trim()) qs.set('search', search.trim());

      const res = await api.requestPaginated<OrderDto[]>(`/admin/orders?${qs.toString()}`, {
        cache: 'no-store',
      });
      setOrders(res.data);
      const meta = (res.meta ?? {}) as { total?: number };
      setTotal(meta.total ?? res.data.length);
    } catch (err) {
      pushToast({
        title: 'Failed to load orders',
        message: err instanceof ApiClientError ? err.message : 'Unable to fetch orders',
        tone: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [country, currency, paymentStatus, pushToast, search, status]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  function handleExport(format: 'csv' | 'xlsx') {
    const qs = new URLSearchParams({ format });
    if (status !== 'all') qs.set('status', status);
    if (paymentStatus !== 'all') qs.set('paymentStatus', paymentStatus);
    if (currency !== 'all') qs.set('currency', currency);
    if (country.trim()) qs.set('country', country.trim());
    if (search.trim()) qs.set('search', search.trim());

    downloadAuthenticatedPdf(
      `/admin/orders/export?${qs.toString()}`,
      `jd-enterprises-orders.${format}`,
    ).catch((err) =>
      pushToast({
        title: 'Export failed',
        message: err instanceof Error ? err.message : 'Unable to export orders',
        tone: 'error',
      }),
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <div className="flex items-center gap-2">
            <ClipboardList className="h-6 w-6 text-jd-blue" />
            <h1 className="text-2xl font-bold text-jd-navy">Export Orders</h1>
            <Badge tone="navy">{total} Orders</Badge>
          </div>
          <p className="mt-1 text-sm text-jd-ink/75">
            Track export contracts from confirmed quotations through fulfillment, payments, and documentation.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link href="/orders/dashboard">
            <Button variant="outline" size="sm">
              <BarChart3 className="h-4 w-4" />
              <span>Orders Analytics</span>
            </Button>
          </Link>
          {canExport ? (
            <>
              <Button variant="outline" size="sm" onClick={() => handleExport('csv')}>
                <Download className="h-4 w-4" />
                <span>Export CSV</span>
              </Button>
              <Button variant="outline" size="sm" onClick={() => handleExport('xlsx')}>
                <FileSpreadsheet className="h-4 w-4" />
                <span>Export Excel</span>
              </Button>
            </>
          ) : null}
          {canWrite ? (
            <Link href="/orders/new">
              <Button size="sm">
                <Plus className="h-4 w-4" />
                <span>New Export Order</span>
              </Button>
            </Link>
          ) : null}
        </div>
      </div>

      <Card>
        <CardContent className="grid gap-3 p-4 md:grid-cols-6">
          <div className="relative md:col-span-2">
            <Search className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-slate-400" />
            <Input
              aria-label="Search orders"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Order #, Quote #, PO #, buyer, commodity..."
              className="pl-9"
            />
          </div>
          <Select aria-label="Order status" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="all">All Statuses</option>
            {ORDER_STATUSES.map((st) => (
              <option key={st} value={st}>
                {ORDER_STATUS_LABELS[st]}
              </option>
            ))}
          </Select>
          <Select
            aria-label="Payment status"
            value={paymentStatus}
            onChange={(e) => setPaymentStatus(e.target.value)}
          >
            <option value="all">All Payment Statuses</option>
            {PAYMENT_STATUSES.map((ps) => (
              <option key={ps} value={ps}>
                {PAYMENT_STATUS_LABELS[ps]}
              </option>
            ))}
          </Select>
          <Select aria-label="Currency" value={currency} onChange={(e) => setCurrency(e.target.value)}>
            <option value="all">All Currencies</option>
            {CURRENCIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </Select>
          <Input
            aria-label="Country filter"
            value={country}
            onChange={(e) => setCountry(e.target.value)}
            placeholder="Country (e.g. UAE)"
          />
        </CardContent>
      </Card>

      {loading ? (
        <LoadingState label="Loading export orders..." />
      ) : orders.length === 0 ? (
        <EmptyState
          title="No export orders found"
          description="Convert an accepted quotation or create a manual export order to begin fulfillment tracking."
          action={
            canWrite ? (
              <Link href="/orders/new">
                <Button size="sm">Create Order</Button>
              </Link>
            ) : undefined
          }
        />
      ) : (
        <Card>
          <CardContent className="overflow-x-auto p-0">
            <table className="w-full min-w-[920px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-jd-bg text-xs font-bold text-jd-navy uppercase">
                  <th className="px-4 py-3">Order #</th>
                  <th className="px-4 py-3">Buyer &amp; Destination</th>
                  <th className="px-4 py-3">Commodities</th>
                  <th className="px-4 py-3">Total / Paid</th>
                  <th className="px-4 py-3">Payment Status</th>
                  <th className="px-4 py-3">Order Status</th>
                  <th className="px-4 py-3">Order Date</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {orders.map((ord) => (
                  <tr key={ord.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <Link
                        href={`/orders/${ord.id}`}
                        className="font-mono font-bold text-jd-blue hover:underline"
                      >
                        {ord.orderNumber}
                      </Link>
                      {ord.quotation ? (
                        <p className="font-mono text-[11px] text-jd-ink/65">
                          From {ord.quotation.quoteNumber} (Rev #{ord.quotation.revisionNumber})
                        </p>
                      ) : (
                        <p className="text-[11px] text-jd-ink/65">Manual Order</p>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <Link
                        href={`/crm/buyers/${ord.buyer.id}`}
                        className="font-semibold text-jd-navy hover:underline"
                      >
                        {ord.buyer.companyName}
                      </Link>
                      <p className="text-xs text-jd-ink/70">
                        {ord.destinationPort}, {ord.destinationCountry || ord.buyer.country} ({ord.incoterm})
                      </p>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {ord.items.map((it, idx) => (
                        <div key={`${it.productName}-${idx}`}>
                          <strong>{it.productName}</strong> ({it.quantity} {it.unit})
                        </div>
                      ))}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs">
                      <div className="font-bold text-jd-navy">
                        {formatMoney(ord.totalAmount, ord.currency)}
                      </div>
                      <div className="text-[11px] text-emerald-700">
                        Paid: {formatMoney(ord.paymentSummary.totalPaid, ord.currency)}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={PAYMENT_STATUS_TONES[ord.paymentStatus]}>
                        {PAYMENT_STATUS_LABELS[ord.paymentStatus]}
                      </Badge>
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={ORDER_STATUS_TONES[ord.orderStatus]}>
                        {ORDER_STATUS_LABELS[ord.orderStatus]}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-xs text-jd-ink/75">
                      {formatDateShort(ord.orderDate)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-2">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() =>
                            downloadAuthenticatedPdf(
                              `/admin/orders/${ord.id}/pdf`,
                              `${ord.orderNumber}.pdf`,
                            ).catch((err) =>
                              pushToast({
                                title: 'PDF download failed',
                                message: err instanceof Error ? err.message : 'Download error',
                                tone: 'error',
                              }),
                            )
                          }
                          title="Download Order Confirmation PDF"
                        >
                          <Download className="h-3.5 w-3.5" />
                        </Button>
                        <Link
                          href={`/orders/${ord.id}`}
                          className="inline-flex items-center gap-1 rounded border border-slate-200 px-2.5 py-1 text-xs font-semibold text-jd-blue hover:bg-jd-bg"
                        >
                          <span>Manage</span>
                          <ExternalLink className="h-3 w-3" />
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
