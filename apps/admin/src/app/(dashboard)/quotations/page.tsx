'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  BarChart3,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Plus,
  Search,
} from 'lucide-react';
import { createApiClient, ApiClientError } from '@jd/api-client';
import { CURRENCIES, PERMISSIONS, QUOTATION_STATUSES, type QuotationDto } from '@jd/shared';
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
import {
  downloadAuthenticatedPdf,
  formatMoney,
  QUOTATION_STATUS_LABELS,
  QUOTATION_STATUS_TONES,
} from '@/lib/rfq-quotation-types';

export default function AdminQuotationsListPage() {
  const { hasPermission } = useAdminAuth();
  const { pushToast } = useToast();
  const canWrite = hasPermission(PERMISSIONS.QUOTATIONS_WRITE);

  const [quotations, setQuotations] = useState<QuotationDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [currency, setCurrency] = useState('all');
  const [country, setCountry] = useState('');
  const [total, setTotal] = useState(0);

  const loadQuotations = useCallback(async () => {
    setLoading(true);
    try {
      const api = createApiClient();
      const qs = new URLSearchParams({ limit: '50' });
      if (status !== 'all') qs.set('status', status);
      if (currency !== 'all') qs.set('currency', currency);
      if (country.trim()) qs.set('country', country.trim());
      if (search.trim()) qs.set('search', search.trim());

      const res = await api.requestPaginated<QuotationDto[]>(`/admin/quotations?${qs.toString()}`, {
        cache: 'no-store',
      });
      setQuotations(res.data);
      const meta = (res.meta ?? {}) as { total?: number };
      setTotal(meta.total ?? res.data.length);
    } catch (err) {
      pushToast({
        title: 'Failed to load quotations',
        message: err instanceof ApiClientError ? err.message : 'Unable to fetch quotations',
        tone: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [country, currency, pushToast, search, status]);

  useEffect(() => {
    loadQuotations();
  }, [loadQuotations]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="h-6 w-6 text-jd-blue" />
            <h1 className="text-2xl font-bold text-jd-navy">Commercial Quotations</h1>
            <Badge tone="navy">{total} Offers</Badge>
          </div>
          <p className="mt-1 text-sm text-jd-ink/75">
            Build server-calculated commercial offers, generate branded PDF quotations, track
            immutable revisions, and monitor buyer acceptance responses.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link href="/quotations/dashboard">
            <Button variant="outline" size="sm">
              <BarChart3 className="h-4 w-4" />
              <span>Analytics</span>
            </Button>
          </Link>
          {canWrite ? (
            <Link href="/quotations/new">
              <Button size="sm">
                <Plus className="h-4 w-4" />
                <span>New Standalone Quotation</span>
              </Button>
            </Link>
          ) : null}
        </div>
      </div>

      <Card>
        <CardContent className="grid gap-3 p-4 md:grid-cols-5">
          <div className="relative md:col-span-2">
            <Search className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-slate-400" />
            <Input
              aria-label="Search quotations"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search quote #, RFQ #, buyer, product..."
              className="pl-9"
            />
          </div>
          <Select aria-label="Filter quote status" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="all">All Statuses</option>
            {QUOTATION_STATUSES.map((s) => (
              <option key={s} value={s}>
                {QUOTATION_STATUS_LABELS[s]}
              </option>
            ))}
          </Select>
          <Select aria-label="Filter quote currency" value={currency} onChange={(e) => setCurrency(e.target.value)}>
            <option value="all">All Currencies</option>
            {CURRENCIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </Select>
          <Input
            aria-label="Filter quote country"
            value={country}
            onChange={(e) => setCountry(e.target.value)}
            placeholder="Country filter..."
          />
        </CardContent>
      </Card>

      {loading && quotations.length === 0 ? (
        <LoadingState label="Loading quotations from MongoDB..." />
      ) : quotations.length === 0 ? (
        <EmptyState
          title="No quotations match current filters"
          description="Create a quotation from an active RFQ or build a standalone commercial offer."
        />
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-jd-bg/60 text-xs font-bold text-jd-navy uppercase">
                  <th className="px-4 py-3">Quote # &amp; Revision</th>
                  <th className="px-4 py-3">Buyer &amp; Port Route</th>
                  <th className="px-4 py-3">Offer Total</th>
                  <th className="px-4 py-3">Status &amp; Validity</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {quotations.map((q) => (
                  <tr key={q.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3.5 align-top">
                      <div className="flex items-center gap-2">
                        <Link
                          href={`/quotations/${q.id}`}
                          className="font-mono text-xs font-bold text-jd-blue hover:underline"
                        >
                          {q.quoteNumber}
                        </Link>
                        <Badge tone="gold" className="text-[10px]">
                          Rev #{q.revisionNumber}
                        </Badge>
                      </div>
                      {q.rfq ? (
                        <p className="mt-1 font-mono text-[11px] text-jd-ink/65">
                          RFQ: {q.rfq.rfqNumber}
                        </p>
                      ) : null}
                    </td>
                    <td className="px-4 py-3.5 align-top">
                      <p className="font-semibold text-jd-navy">{q.buyer.companyName}</p>
                      <p className="text-xs text-jd-ink/75">
                        {q.incoterm} &bull; {q.portOfLoading} &rarr; {q.destinationPort} (
                        {q.buyer.country})
                      </p>
                    </td>
                    <td className="px-4 py-3.5 align-top">
                      <p className="font-mono text-sm font-bold text-jd-navy">
                        {formatMoney(q.totalAmount, q.currency)}
                      </p>
                      <p className="text-[11px] text-jd-ink/65">
                        {q.items.length} line item(s) &bull; Charges:{' '}
                        {formatMoney(q.chargesTotal, q.currency)}
                      </p>
                    </td>
                    <td className="space-y-1 px-4 py-3.5 align-top">
                      <div>
                        <Badge tone={QUOTATION_STATUS_TONES[q.status]}>
                          {QUOTATION_STATUS_LABELS[q.status]}
                        </Badge>
                      </div>
                      <p className="text-xs text-jd-ink/65">
                        Valid until {formatDateShort(q.validUntil)}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 text-right align-top">
                      <div className="inline-flex gap-2">
                        <Button
                          size="sm"
                          variant="ghost"
                          title="Download PDF"
                          onClick={() =>
                            downloadAuthenticatedPdf(
                              `/admin/quotations/${q.id}/pdf`,
                              `${q.quoteNumber}-Rev${q.revisionNumber}.pdf`,
                            ).catch((err) =>
                              pushToast({
                                title: 'PDF download failed',
                                message: err instanceof Error ? err.message : 'Unable to download',
                                tone: 'error',
                              }),
                            )
                          }
                        >
                          <Download className="h-3.5 w-3.5" />
                        </Button>
                        <Link href={`/quotations/${q.id}`}>
                          <Button size="sm" variant="outline">
                            <ExternalLink className="h-3.5 w-3.5" />
                            <span>Open</span>
                          </Button>
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
