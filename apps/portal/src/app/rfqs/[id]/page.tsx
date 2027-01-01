'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, Download, FileSpreadsheet, FileText } from 'lucide-react';
import { createApiClient, ApiClientError } from '@jd/api-client';
import type { RfqDto } from '@jd/shared';
import { Badge, Button, Card, CardContent, CardHeader, EmptyState, LoadingState, useToast } from '@jd/ui';
import { PortalShell } from '@/components/PortalShell';
import {
  downloadPortalFile,
  formatDateShort,
  formatDateTime,
  RFQ_STATUS_LABELS,
  RFQ_STATUS_TONES,
} from '@/lib/portal-types';

function PortalRfqDetailContent() {
  const params = useParams<{ id: string }>();
  const rfqId = String(params.id);
  const { pushToast } = useToast();

  const [rfq, setRfq] = useState<RfqDto | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const api = createApiClient();
    api
      .request<RfqDto>(`/portal/rfqs/${rfqId}`, { cache: 'no-store' })
      .then((d) => setRfq(d))
      .catch((err) => {
        pushToast({
          title: 'Failed to load RFQ',
          message: err instanceof ApiClientError ? err.message : 'Unable to fetch RFQ',
          tone: 'error',
        });
      })
      .finally(() => setLoading(false));
  }, [pushToast, rfqId]);

  if (loading) return <LoadingState label="Loading RFQ details..." />;
  if (!rfq) {
    return (
      <EmptyState
        title="RFQ unavailable"
        description="This RFQ was not found or belongs to another buyer."
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <Link
            href="/rfqs"
            className="mb-2 inline-flex items-center gap-1.5 text-xs font-semibold text-jd-blue hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to My RFQs</span>
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-mono text-2xl font-bold text-jd-navy">{rfq.rfqNumber}</h1>
            <Badge tone={RFQ_STATUS_TONES[rfq.status]}>{RFQ_STATUS_LABELS[rfq.status]}</Badge>
          </div>
          <p className="mt-1 text-sm text-jd-ink/75">
            {rfq.incoterm} &bull; {rfq.destinationPort}, {rfq.destinationCountry} &bull; Target
            Delivery: {formatDateShort(rfq.preferredDeliveryDate)}
          </p>
        </div>

        {rfq.quotation ? (
          <Link href={`/quotations/${rfq.quotation.id}`}>
            <Button size="sm">
              <FileSpreadsheet className="h-4 w-4" />
              <span>View Quotation ({rfq.quotation.quoteNumber})</span>
            </Button>
          </Link>
        ) : null}
      </div>

      <Card>
        <CardHeader>
          <span className="font-bold text-jd-navy">Requested Commodities ({rfq.items.length})</span>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-jd-bg/60 font-bold text-jd-navy uppercase">
                  <th className="px-3 py-2">Commodity</th>
                  <th className="px-3 py-2">Grade &amp; Specs</th>
                  <th className="px-3 py-2">Packaging</th>
                  <th className="px-3 py-2 text-right">Quantity</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rfq.items.map((it, i) => (
                  <tr key={i}>
                    <td className="px-3 py-2.5 font-semibold text-jd-navy">{it.productName}</td>
                    <td className="px-3 py-2.5">
                      <p className="font-medium">{it.grade}</p>
                      {it.specifications ? (
                        <p className="text-[11px] text-jd-ink/70">{it.specifications}</p>
                      ) : null}
                    </td>
                    <td className="px-3 py-2.5">{it.packagingRequirement || '—'}</td>
                    <td className="px-3 py-2.5 text-right font-mono font-bold">
                      {it.quantity} {it.unit}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {rfq.attachments.length > 0 ? (
        <Card>
          <CardHeader>
            <span className="font-bold text-jd-navy">Attachments</span>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {rfq.attachments.map((att, i) => (
              <div
                key={i}
                className="flex items-center justify-between rounded border border-slate-200 px-3 py-2"
              >
                <span className="flex items-center gap-2 font-medium text-jd-navy">
                  <FileText className="h-3.5 w-3.5 text-jd-blue" />
                  {att.filename}
                </span>
                {att.documentId ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      downloadPortalFile(
                        `/portal/documents/${att.documentId}/download`,
                        att.filename,
                      )
                    }
                  >
                    <Download className="h-3.5 w-3.5" />
                  </Button>
                ) : null}
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <span className="font-bold text-jd-navy">Messages from Trade Desk</span>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {rfq.comments.length === 0 ? (
              <p className="text-jd-ink/65">No messages yet.</p>
            ) : (
              rfq.comments.map((c, i) => (
                <div key={i} className="rounded border border-slate-200 p-3">
                  <div className="flex justify-between text-jd-ink/65">
                    <strong className="text-jd-navy">{c.authorName}</strong>
                    <span>{formatDateTime(c.createdAt)}</span>
                  </div>
                  <p className="mt-1 text-jd-ink">{c.comment}</p>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <span className="font-bold text-jd-navy">RFQ Status History</span>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {[...rfq.statusHistory].reverse().map((s, i) => (
              <div key={i} className="flex justify-between rounded border border-slate-100 px-3 py-2">
                <span className="font-semibold text-jd-navy">{RFQ_STATUS_LABELS[s.status]}</span>
                <span className="text-jd-ink/65">{formatDateTime(s.createdAt)}</span>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default function PortalRfqDetailPage() {
  return (
    <PortalShell>
      <PortalRfqDetailContent />
    </PortalShell>
  );
}
