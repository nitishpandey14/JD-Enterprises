'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ExternalLink, FileText, Plus, Search } from 'lucide-react';
import { createApiClient, ApiClientError } from '@jd/api-client';
import { PERMISSIONS, RFQ_STATUSES, type RfqDto } from '@jd/shared';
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
import { RFQ_STATUS_LABELS, RFQ_STATUS_TONES } from '@/lib/rfq-quotation-types';

export default function AdminRfqsListPage() {
  const { hasPermission } = useAdminAuth();
  const { pushToast } = useToast();
  const canWrite = hasPermission(PERMISSIONS.RFQS_WRITE);

  const [rfqs, setRfqs] = useState<RfqDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [country, setCountry] = useState('');
  const [total, setTotal] = useState(0);

  const loadRfqs = useCallback(async () => {
    setLoading(true);
    try {
      const api = createApiClient();
      const qs = new URLSearchParams({ limit: '50' });
      if (status !== 'all') qs.set('status', status);
      if (country.trim()) qs.set('country', country.trim());
      if (search.trim()) qs.set('search', search.trim());
      const res = await api.requestPaginated<RfqDto[]>(`/admin/rfqs?${qs.toString()}`, {
        cache: 'no-store',
      });
      setRfqs(res.data);
      const meta = (res.meta ?? {}) as { total?: number };
      setTotal(meta.total ?? res.data.length);
    } catch (err) {
      pushToast({
        title: 'Failed to load RFQs',
        message: err instanceof ApiClientError ? err.message : 'Unable to fetch RFQs',
        tone: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [country, pushToast, search, status]);

  useEffect(() => {
    loadRfqs();
  }, [loadRfqs]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <div className="flex items-center gap-2">
            <FileText className="h-6 w-6 text-jd-blue" />
            <h1 className="text-2xl font-bold text-jd-navy">RFQ Management</h1>
            <Badge tone="navy">{total} RFQs</Badge>
          </div>
          <p className="mt-1 text-sm text-jd-ink/75">
            Review buyer requests for quotation across commodities, specifications, ports, and
            convert approved RFQs into structured commercial offers.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {canWrite ? (
            <Link href="/rfqs/new">
              <Button size="sm">
                <Plus className="h-4 w-4" />
                <span>Create RFQ</span>
              </Button>
            </Link>
          ) : null}
        </div>
      </div>

      <Card>
        <CardContent className="grid gap-3 p-4 md:grid-cols-4">
          <div className="relative md:col-span-2">
            <Search className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-slate-400" />
            <Input
              aria-label="Search RFQs"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search RFQ #, buyer, product, destination port..."
              className="pl-9"
            />
          </div>
          <Select
            aria-label="Filter RFQ status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="all">All RFQ Statuses</option>
            {RFQ_STATUSES.map((s) => (
              <option key={s} value={s}>
                {RFQ_STATUS_LABELS[s]}
              </option>
            ))}
          </Select>
          <Input
            aria-label="Filter RFQ country"
            value={country}
            onChange={(e) => setCountry(e.target.value)}
            placeholder="Country filter (e.g. UAE)"
          />
        </CardContent>
      </Card>

      {loading && rfqs.length === 0 ? (
        <LoadingState label="Loading RFQs from MongoDB..." />
      ) : rfqs.length === 0 ? (
        <EmptyState
          title="No RFQs match current filters"
          description="Create an RFQ manually, convert an approved enquiry, or wait for Buyer Portal submissions."
        />
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[880px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-jd-bg/60 text-xs font-bold text-jd-navy uppercase">
                  <th className="px-4 py-3">RFQ Number</th>
                  <th className="px-4 py-3">Buyer &amp; Destination</th>
                  <th className="px-4 py-3">Commodities &amp; Quantities</th>
                  <th className="px-4 py-3">Status &amp; Owner</th>
                  <th className="px-4 py-3">Linked Quotation</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rfqs.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3.5 align-top">
                      <Link
                        href={`/rfqs/${r.id}`}
                        className="font-mono text-xs font-bold text-jd-blue hover:underline"
                      >
                        {r.rfqNumber}
                      </Link>
                      <p className="mt-1 text-[11px] text-jd-ink/60">
                        {r.source.replace(/_/g, ' ')} &bull; {formatDateShort(r.createdAt)}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 align-top">
                      <p className="font-semibold text-jd-navy">{r.buyer.companyName}</p>
                      <p className="text-xs text-jd-ink/75">
                        {r.incoterm} &bull; {r.destinationPort}, {r.destinationCountry}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 align-top text-xs">
                      <ul className="space-y-0.5">
                        {r.items.map((it, idx) => (
                          <li key={idx}>
                            <strong className="text-jd-navy">{it.productName}</strong> ({it.grade}) —{' '}
                            {it.quantity} {it.unit}
                          </li>
                        ))}
                      </ul>
                    </td>
                    <td className="space-y-1 px-4 py-3.5 align-top">
                      <div>
                        <Badge tone={RFQ_STATUS_TONES[r.status]}>
                          {RFQ_STATUS_LABELS[r.status]}
                        </Badge>
                      </div>
                      <p className="text-xs text-jd-ink/70">
                        {r.assignedTo ? r.assignedTo.fullName : 'Unassigned'}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 align-top text-xs">
                      {r.quotation ? (
                        <Link
                          href={`/quotations/${r.quotation.id}`}
                          className="font-mono font-bold text-jd-blue hover:underline"
                        >
                          {r.quotation.quoteNumber} (Rev #{r.quotation.revisionNumber})
                        </Link>
                      ) : (
                        <span className="text-jd-ink/60">Not quoted yet</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-right align-top">
                      <Link href={`/rfqs/${r.id}`}>
                        <Button size="sm" variant="outline">
                          <ExternalLink className="h-3.5 w-3.5" />
                          <span>Open</span>
                        </Button>
                      </Link>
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
