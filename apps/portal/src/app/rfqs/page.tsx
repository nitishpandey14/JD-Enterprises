'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ExternalLink, FileText, Plus, Search } from 'lucide-react';
import { createApiClient, ApiClientError } from '@jd/api-client';
import { RFQ_STATUSES, type RfqDto } from '@jd/shared';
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
import { PortalShell } from '@/components/PortalShell';
import { formatDateShort, RFQ_STATUS_LABELS, RFQ_STATUS_TONES } from '@/lib/portal-types';

function PortalRfqsContent() {
  const { pushToast } = useToast();
  const [rfqs, setRfqs] = useState<RfqDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');

  const loadRfqs = useCallback(async () => {
    setLoading(true);
    try {
      const api = createApiClient();
      const qs = new URLSearchParams({ limit: '50' });
      if (status !== 'all') qs.set('status', status);
      if (search.trim()) qs.set('search', search.trim());
      const res = await api.requestPaginated<RfqDto[]>(`/portal/rfqs?${qs.toString()}`, {
        cache: 'no-store',
      });
      setRfqs(res.data);
    } catch (err) {
      pushToast({
        title: 'Failed to load RFQs',
        message: err instanceof ApiClientError ? err.message : 'Unable to fetch RFQs',
        tone: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [pushToast, search, status]);

  useEffect(() => {
    loadRfqs();
  }, [loadRfqs]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <div className="flex items-center gap-2">
            <FileText className="h-6 w-6 text-jd-blue" />
            <h1 className="text-2xl font-bold text-jd-navy">My Requests for Quotation (RFQs)</h1>
          </div>
          <p className="mt-1 text-sm text-jd-ink/75">
            Track submitted commodity requirements, review JD Enterprises feedback, and open
            corresponding price quotations.
          </p>
        </div>

        <Link href="/rfqs/new">
          <Button size="sm">
            <Plus className="h-4 w-4" />
            <span>Submit New RFQ</span>
          </Button>
        </Link>
      </div>

      <Card>
        <CardContent className="grid gap-3 p-4 sm:grid-cols-3">
          <div className="relative sm:col-span-2">
            <Search className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-slate-400" />
            <Input
              aria-label="Search my RFQs"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search RFQ #, product, destination port..."
              className="pl-9"
            />
          </div>
          <Select aria-label="Filter status" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="all">All Statuses</option>
            {RFQ_STATUSES.map((s) => (
              <option key={s} value={s}>
                {RFQ_STATUS_LABELS[s]}
              </option>
            ))}
          </Select>
        </CardContent>
      </Card>

      {loading && rfqs.length === 0 ? (
        <LoadingState label="Loading your RFQs..." />
      ) : rfqs.length === 0 ? (
        <EmptyState
          title="No RFQs found"
          description="Create your first Request for Quotation to receive formal pricing."
        />
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-jd-bg/60 text-xs font-bold text-jd-navy uppercase">
                  <th className="px-4 py-3">RFQ #</th>
                  <th className="px-4 py-3">Requested Products</th>
                  <th className="px-4 py-3">Destination</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Quotation</th>
                  <th className="px-4 py-3 text-right">View</th>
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
                        {formatDateShort(r.createdAt)}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 align-top text-xs">
                      {r.items.map((it, i) => (
                        <p key={i}>
                          <strong className="text-jd-navy">{it.productName}</strong> ({it.grade}) —{' '}
                          {it.quantity} {it.unit}
                        </p>
                      ))}
                    </td>
                    <td className="px-4 py-3.5 align-top text-xs">
                      {r.incoterm} &bull; {r.destinationPort}, {r.destinationCountry}
                    </td>
                    <td className="px-4 py-3.5 align-top">
                      <Badge tone={RFQ_STATUS_TONES[r.status]}>{RFQ_STATUS_LABELS[r.status]}</Badge>
                    </td>
                    <td className="px-4 py-3.5 align-top text-xs">
                      {r.quotation ? (
                        <Link
                          href={`/quotations/${r.quotation.id}`}
                          className="font-mono font-bold text-jd-blue hover:underline"
                        >
                          {r.quotation.quoteNumber}
                        </Link>
                      ) : (
                        <span className="text-jd-ink/60">Pending</span>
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

export default function PortalRfqsPage() {
  return (
    <PortalShell>
      <PortalRfqsContent />
    </PortalShell>
  );
}
