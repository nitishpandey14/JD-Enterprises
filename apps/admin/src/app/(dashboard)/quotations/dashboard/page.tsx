'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  Plus,
  RefreshCw,
  Send,
  TrendingUp,
  XCircle,
} from 'lucide-react';
import { createApiClient, ApiClientError } from '@jd/api-client';
import {
  CURRENCIES,
  PERMISSIONS,
  QUOTATION_STATUSES,
  type RfqQuotationDashboardKpis,
} from '@jd/shared';
import {
  Badge,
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
import {
  formatMoney,
  QUOTATION_STATUS_LABELS,
} from '@/lib/rfq-quotation-types';

export default function QuotationsDashboardPage() {
  const { hasPermission } = useAdminAuth();
  const { pushToast } = useToast();

  const [kpis, setKpis] = useState<RfqQuotationDashboardKpis | null>(null);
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
        api.request<RfqQuotationDashboardKpis>(`/admin/quotations/dashboard${qStr}`, {
          cache: 'no-store',
        }),
        api.requestPaginated<AdminBuyerDto[]>('/admin/crm/buyers?limit=100'),
      ]);
      setKpis(data);
      setBuyers(bRes.data);
    } catch (err) {
      pushToast({
        title: 'Dashboard load failed',
        message: err instanceof ApiClientError ? err.message : 'Unable to fetch quotation KPIs',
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
            <h1 className="text-2xl font-bold text-jd-navy">
              RFQ &amp; Quotation Analytics Dashboard
            </h1>
          </div>
          <p className="mt-1 text-sm text-jd-ink/75">
            Track export RFQ intake, quotation volume, buyer acceptances, expiring validity
            windows, and commercial conversion rates.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link href="/rfqs">
            <Button variant="outline" size="sm">
              <FileText className="h-4 w-4" />
              <span>RFQs</span>
            </Button>
          </Link>
          <Link href="/quotations">
            <Button variant="outline" size="sm">
              <FileSpreadsheet className="h-4 w-4" />
              <span>Quotations</span>
            </Button>
          </Link>
          {hasPermission(PERMISSIONS.QUOTATIONS_WRITE) ? (
            <Link href="/quotations/new">
              <Button size="sm">
                <Plus className="h-4 w-4" />
                <span>New Quotation</span>
              </Button>
            </Link>
          ) : null}
        </div>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="grid gap-3 p-4 md:grid-cols-4 lg:grid-cols-8">
          <Input
            type="date"
            aria-label="Date from"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
          />
          <Input
            type="date"
            aria-label="Date to"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
          />
          <Select aria-label="Buyer filter" value={buyerId} onChange={(e) => setBuyerId(e.target.value)}>
            <option value="">All Buyers</option>
            {buyers.map((b) => (
              <option key={b.id} value={b.id}>
                {b.companyName}
              </option>
            ))}
          </Select>
          <Input
            aria-label="Product filter"
            value={product}
            onChange={(e) => setProduct(e.target.value)}
            placeholder="Product..."
          />
          <Input
            aria-label="Country filter"
            value={country}
            onChange={(e) => setCountry(e.target.value)}
            placeholder="Country..."
          />
          <Select aria-label="Currency filter" value={currency} onChange={(e) => setCurrency(e.target.value)}>
            <option value="all">All Currencies</option>
            {CURRENCIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </Select>
          <Select aria-label="Status filter" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="all">All Statuses</option>
            {QUOTATION_STATUSES.map((s) => (
              <option key={s} value={s}>
                {QUOTATION_STATUS_LABELS[s]}
              </option>
            ))}
          </Select>
          <Button type="button" variant="outline" size="sm" onClick={loadDashboard}>
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Apply</span>
          </Button>
        </CardContent>
      </Card>

      {loading && !kpis ? (
        <LoadingState label="Computing RFQ & Quotation metrics..." />
      ) : !kpis ? (
        <EmptyState title="Unable to load KPIs" description="Please refresh to retry." />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Card>
              <CardContent className="p-5">
                <p className="text-xs font-semibold text-jd-ink/65 uppercase">Total RFQs</p>
                <p className="mt-2 text-3xl font-bold text-jd-navy">{kpis.totalRfqs}</p>
                <p className="mt-1 text-xs text-jd-ink/70">
                  New: <strong>{kpis.newRfqs}</strong> &bull; Under Review:{' '}
                  <strong>{kpis.rfqsUnderReview}</strong>
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-5">
                <div className="flex items-center justify-between text-xs font-semibold text-jd-ink/65 uppercase">
                  <span>Quotations In Progress</span>
                  <Badge tone="neutral">Draft / Clarif.</Badge>
                </div>
                <p className="mt-2 text-3xl font-bold text-jd-navy">
                  {kpis.quotationsInProgress}
                </p>
                <p className="mt-1 text-xs text-jd-ink/70">
                  Total Quotes: <strong>{kpis.totalQuotations}</strong>
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-5">
                <div className="flex items-center justify-between text-xs font-semibold text-jd-ink/65 uppercase">
                  <span>Quotations Sent (Active)</span>
                  <Send className="h-4 w-4 text-jd-blue" />
                </div>
                <p className="mt-2 text-3xl font-bold text-jd-blue">{kpis.quotationsSent}</p>
                <p className="mt-1 text-xs text-jd-ink/70">Awaiting buyer decision</p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-5">
                <div className="flex items-center justify-between text-xs font-semibold text-jd-ink/65 uppercase">
                  <span>Accepted Quotations</span>
                  <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                </div>
                <p className="mt-2 text-3xl font-bold text-emerald-700">
                  {kpis.acceptedQuotations}
                </p>
                <p className="mt-1 text-xs text-jd-ink/70">Buyer confirmed deals</p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-5">
                <div className="flex items-center justify-between text-xs font-semibold text-jd-ink/65 uppercase">
                  <span>Rejected Quotations</span>
                  <XCircle className="h-4 w-4 text-red-700" />
                </div>
                <p className="mt-2 text-3xl font-bold text-red-700">{kpis.rejectedQuotations}</p>
                <p className="mt-1 text-xs text-jd-ink/70">Available for price revision</p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-5">
                <div className="flex items-center justify-between text-xs font-semibold text-jd-ink/65 uppercase">
                  <span>Conversion &amp; Expiring (7d)</span>
                  <TrendingUp className="h-4 w-4 text-jd-gold" />
                </div>
                <div className="mt-2 flex items-baseline justify-between">
                  <p className="text-3xl font-bold text-jd-navy">
                    {kpis.quotationConversionRatePercent}%
                  </p>
                  {kpis.expiringQuotations > 0 ? (
                    <Badge tone="warning">
                      <AlertTriangle className="h-3 w-3" />
                      {kpis.expiringQuotations} Expiring
                    </Badge>
                  ) : (
                    <Badge tone="success">0 Expiring</Badge>
                  )}
                </div>
                <p className="mt-1 text-xs text-jd-ink/70">Accepted / Dispatched Quotes</p>
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            <Card>
              <CardHeader>
                <span className="font-bold text-jd-navy">Quotations by Status</span>
              </CardHeader>
              <CardContent className="space-y-3">
                {kpis.byStatus.length === 0 ? (
                  <p className="text-xs text-jd-ink/65">No quotations in selected range.</p>
                ) : (
                  kpis.byStatus.map((s) => (
                    <div key={s.status} className="space-y-1 text-xs">
                      <div className="flex justify-between">
                        <span className="font-medium text-jd-navy">
                          {QUOTATION_STATUS_LABELS[s.status]}
                        </span>
                        <span className="font-mono font-bold">{s.count}</span>
                      </div>
                      <div className="h-2 w-full rounded bg-slate-100">
                        <div
                          className="h-full rounded bg-jd-blue"
                          style={{ width: `${Math.max(5, Math.round((s.count / maxStatus) * 100))}%` }}
                        />
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <span className="font-bold text-jd-navy">Offer Volume by Currency</span>
              </CardHeader>
              <CardContent className="space-y-2.5 text-xs">
                {kpis.byCurrency.length === 0 ? (
                  <p className="text-jd-ink/65">No quoted values yet.</p>
                ) : (
                  kpis.byCurrency.map((c) => (
                    <div
                      key={c.currency}
                      className="flex items-center justify-between rounded border border-slate-200 px-3 py-2"
                    >
                      <div>
                        <span className="font-bold text-jd-navy">{c.currency}</span>
                        <span className="ml-2 text-jd-ink/65">({c.count} quotes)</span>
                      </div>
                      <span className="font-mono font-bold text-jd-blue">
                        {formatMoney(c.totalValue, c.currency)}
                      </span>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <span className="font-bold text-jd-navy">Top Quoted Markets</span>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                {kpis.byCountry.length === 0 ? (
                  <p className="text-jd-ink/65">No country breakdown yet.</p>
                ) : (
                  kpis.byCountry.map((c) => (
                    <div key={c.country} className="space-y-1">
                      <div className="flex justify-between">
                        <span className="font-medium text-jd-navy">{c.country}</span>
                        <span className="font-mono font-bold">{c.count}</span>
                      </div>
                      <div className="h-2 w-full rounded bg-slate-100">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-jd-sky to-jd-blue"
                          style={{ width: `${Math.max(5, Math.round((c.count / maxCountry) * 100))}%` }}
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
