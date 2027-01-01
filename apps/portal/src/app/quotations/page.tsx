'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Download, ExternalLink, FileSpreadsheet, Search } from 'lucide-react';
import { createApiClient, ApiClientError } from '@jd/api-client';
import { QUOTATION_STATUSES, type QuotationDto } from '@jd/shared';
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
import {
  downloadPortalFile,
  formatDateShort,
  formatMoney,
  QUOTATION_STATUS_LABELS,
  QUOTATION_STATUS_TONES,
} from '@/lib/portal-types';

function PortalQuotationsContent() {
  const { pushToast } = useToast();
  const [quotations, setQuotations] = useState<QuotationDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');

  const loadQuotes = useCallback(async () => {
    setLoading(true);
    try {
      const api = createApiClient();
      const qs = new URLSearchParams({ limit: '50' });
      if (status !== 'all') qs.set('status', status);
      if (search.trim()) qs.set('search', search.trim());
      const res = await api.requestPaginated<QuotationDto[]>(
        `/portal/quotations?${qs.toString()}`,
        { cache: 'no-store' },
      );
      setQuotations(res.data);
    } catch (err) {
      pushToast({
        title: 'Failed to load quotations',
        message: err instanceof ApiClientError ? err.message : 'Unable to fetch quotations',
        tone: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [pushToast, search, status]);

  useEffect(() => {
    loadQuotes();
  }, [loadQuotes]);

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-5">
        <div className="flex items-center gap-2">
          <FileSpreadsheet className="h-6 w-6 text-jd-blue" />
          <h1 className="text-2xl font-bold text-jd-navy">Official Commercial Quotations</h1>
        </div>
        <p className="mt-1 text-sm text-jd-ink/75">
          Inspect itemized commodity quotations issued for your company, compare revisions,
          download branded PDFs, request clarification, or confirm acceptance.
        </p>
      </div>

      <Card>
        <CardContent className="grid gap-3 p-4 sm:grid-cols-3">
          <div className="relative sm:col-span-2">
            <Search className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-slate-400" />
            <Input
              aria-label="Search my quotations"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search quote #, RFQ #, commodity, destination port..."
              className="pl-9"
            />
          </div>
          <Select aria-label="Filter quote status" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="all">All Statuses</option>
            {QUOTATION_STATUSES.filter((s) => s !== 'draft').map((s) => (
              <option key={s} value={s}>
                {QUOTATION_STATUS_LABELS[s]}
              </option>
            ))}
          </Select>
        </CardContent>
      </Card>

      {loading && quotations.length === 0 ? (
        <LoadingState label="Loading your quotations..." />
      ) : quotations.length === 0 ? (
        <EmptyState
          title="No quotations dispatched yet"
          description="Submitted RFQs will appear here once JD Enterprises prepares and dispatches a quotation."
        />
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-jd-bg/60 text-xs font-bold text-jd-navy uppercase">
                  <th className="px-4 py-3">Quotation #</th>
                  <th className="px-4 py-3">Terms &amp; Port</th>
                  <th className="px-4 py-3">Total Offer</th>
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
                        <p className="mt-1 font-mono text-[11px] text-jd-ink/60">
                          RFQ: {q.rfq.rfqNumber}
                        </p>
                      ) : null}
                    </td>
                    <td className="px-4 py-3.5 align-top text-xs">
                      <p className="font-semibold text-jd-navy">
                        {q.incoterm} &bull; {q.portOfLoading} &rarr; {q.destinationPort}
                      </p>
                      <p className="text-jd-ink/70">{q.items.map((i) => i.productName).join(', ')}</p>
                    </td>
                    <td className="px-4 py-3.5 align-top">
                      <p className="font-mono text-sm font-bold text-jd-navy">
                        {formatMoney(q.totalAmount, q.currency)}
                      </p>
                    </td>
                    <td className="space-y-1 px-4 py-3.5 align-top">
                      <div>
                        <Badge tone={QUOTATION_STATUS_TONES[q.status]}>
                          {QUOTATION_STATUS_LABELS[q.status]}
                        </Badge>
                      </div>
                      <p className="text-xs text-jd-ink/60">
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
                            downloadPortalFile(
                              `/portal/quotations/${q.id}/pdf`,
                              `${q.quoteNumber}-Rev${q.revisionNumber}.pdf`,
                            ).catch((err) =>
                              pushToast({
                                title: 'Download failed',
                                message: err instanceof Error ? err.message : 'Unable to download PDF',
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
                            <span>Review &amp; Respond</span>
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

export default function PortalQuotationsPage() {
  return (
    <PortalShell>
      <PortalQuotationsContent />
    </PortalShell>
  );
}
