'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ClipboardList, Download, ExternalLink } from 'lucide-react';
import { createApiClient, ApiClientError } from '@jd/api-client';
import { ORDER_STATUS_LABELS, type OrderDto } from '@jd/shared';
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
import {
  downloadPortalFile,
  formatDateShort,
  formatMoney,
  ORDER_STATUS_TONES,
  PAYMENT_STATUS_LABELS,
  PAYMENT_STATUS_TONES,
} from '@/lib/portal-types';

function PortalOrdersListContent() {
  const { pushToast } = useToast();
  const [orders, setOrders] = useState<OrderDto[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const api = createApiClient();
    api
      .requestPaginated<OrderDto[]>('/portal/orders?limit=50', { cache: 'no-store' })
      .then((res) => setOrders(res.data))
      .catch((err) =>
        pushToast({
          title: 'Failed to load orders',
          message: err instanceof ApiClientError ? err.message : 'Unable to fetch your orders',
          tone: 'error',
        }),
      )
      .finally(() => setLoading(false));
  }, [pushToast]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <div className="flex items-center gap-2">
            <ClipboardList className="h-6 w-6 text-jd-blue" />
            <h1 className="text-2xl font-bold text-jd-navy">My Export Orders</h1>
          </div>
          <p className="mt-1 text-sm text-jd-ink/75">
            Track confirmed JD Enterprises orders, commercial snapshots, payment progress, and authorized documents.
          </p>
        </div>
      </div>

      {loading ? (
        <LoadingState label="Loading your confirmed orders..." />
      ) : orders.length === 0 ? (
        <EmptyState
          title="No confirmed orders yet"
          description="Accepted quotations converted into active export orders will appear here."
          action={
            <Link href="/quotations">
              <Button size="sm">View My Quotations</Button>
            </Link>
          }
        />
      ) : (
        <Card>
          <CardContent className="overflow-x-auto p-0">
            <table className="w-full min-w-[780px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-jd-bg text-xs font-bold text-jd-navy uppercase">
                  <th className="px-4 py-3">Order #</th>
                  <th className="px-4 py-3">Route &amp; Term</th>
                  <th className="px-4 py-3">Products</th>
                  <th className="px-4 py-3">Order Total / Paid</th>
                  <th className="px-4 py-3">Payment Status</th>
                  <th className="px-4 py-3">Order Progress</th>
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
                      <p className="text-[11px] text-jd-ink/65">
                        Ordered {formatDateShort(ord.orderDate)}
                        {ord.quotation ? ` • ${ord.quotation.quoteNumber}` : ''}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <strong>{ord.incoterm}</strong> &bull; {ord.portOfLoading} &rarr;{' '}
                      {ord.destinationPort}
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
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-2">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() =>
                            downloadPortalFile(
                              `/portal/orders/${ord.id}/pdf`,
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
                          <span>Track</span>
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

export default function PortalOrdersPage() {
  return (
    <PortalShell>
      <PortalOrdersListContent />
    </PortalShell>
  );
}
