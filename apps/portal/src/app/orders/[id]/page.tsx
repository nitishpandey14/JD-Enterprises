'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  ArrowLeft,
  CheckCircle2,
  ClipboardList,
  CreditCard,
  Download,
  FileText,
  Lock,
  Ship,
} from 'lucide-react';
import { createApiClient, ApiClientError } from '@jd/api-client';
import {
  ORDER_STATUS_LABELS,
  SHIPMENT_STATUS_LABELS,
  type OrderDto,
  type OrderStatus,
  type ShipmentDto,
} from '@jd/shared';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  EmptyState,
  LoadingState,
  useToast,
} from '@jd/ui';
import { PortalShell } from '@/components/PortalShell';
import {
  downloadPortalFile,
  formatDateShort,
  formatDateTime,
  formatMoney,
  ORDER_DOC_CATEGORY_LABELS,
  ORDER_STATUS_TONES,
  PAYMENT_STATUS_LABELS,
  PAYMENT_STATUS_TONES,
  PAYMENT_TYPE_LABELS,
  SHIPMENT_STATUS_TONES,
} from '@/lib/portal-types';

const PROGRESS_STAGES: readonly OrderStatus[] = [
  'confirmed',
  'procurement_in_progress',
  'quality_inspection',
  'ready_for_shipment',
  'shipment_in_progress',
  'delivered',
  'completed',
];

function stageRank(status: OrderStatus): number {
  if (status === 'pending_confirmation' || status === 'advance_payment_pending' || status === 'payment_partially_received') {
    return 0;
  }
  return PROGRESS_STAGES.indexOf(status);
}

function PortalOrderDetailContent() {
  const params = useParams<{ id: string }>();
  const orderId = String(params.id);
  const { pushToast } = useToast();

  const [order, setOrder] = useState<OrderDto | null>(null);
  const [shipments, setShipments] = useState<ShipmentDto[]>([]);
  const [loading, setLoading] = useState(true);

  const loadOrder = useCallback(() => {
    setLoading(true);
    const api = createApiClient();
    Promise.all([
      api.request<OrderDto>(`/portal/orders/${orderId}`, { cache: 'no-store' }),
      api
        .requestPaginated<ShipmentDto[]>(`/portal/shipments?orderId=${orderId}&limit=10`, {
          cache: 'no-store',
        })
        .then((r) => r.data)
        .catch(() => [] as ShipmentDto[]),
    ])
      .then(([ord, ships]) => {
        setOrder(ord);
        setShipments(ships);
      })
      .catch((err) =>
        pushToast({
          title: 'Unable to load order',
          message: err instanceof ApiClientError ? err.message : 'Order unavailable',
          tone: 'error',
        }),
      )
      .finally(() => setLoading(false));
  }, [orderId, pushToast]);

  useEffect(() => {
    loadOrder();
  }, [loadOrder]);

  if (loading) return <LoadingState label="Loading export order details..." />;
  if (!order) {
    return (
      <EmptyState
        title="Order not accessible"
        description="This order does not exist or belongs to another buyer account."
      />
    );
  }

  const currentRank = stageRank(order.orderStatus);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <Link
            href="/orders"
            className="mb-2 inline-flex items-center gap-1.5 text-xs font-semibold text-jd-blue hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to My Orders</span>
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-mono text-2xl font-bold text-jd-navy">{order.orderNumber}</h1>
            <Badge tone={ORDER_STATUS_TONES[order.orderStatus]}>
              {ORDER_STATUS_LABELS[order.orderStatus]}
            </Badge>
            <Badge tone={PAYMENT_STATUS_TONES[order.paymentStatus]}>
              Payment: {PAYMENT_STATUS_LABELS[order.paymentStatus]}
            </Badge>
            <span className="font-mono text-lg font-bold text-jd-blue">
              {formatMoney(order.totalAmount, order.currency)}
            </span>
          </div>
          <p className="mt-1 text-sm text-jd-ink/75">
            {order.incoterm} &bull; {order.portOfLoading} &rarr; {order.destinationPort},{' '}
            {order.destinationCountry || order.buyer.country}
            {order.quotation ? (
              <>
                {' '}
                &bull; Accepted Offer:{' '}
                <Link
                  href={`/quotations/${order.quotation.id}`}
                  className="font-mono text-jd-blue underline"
                >
                  {order.quotation.quoteNumber} (Rev #{order.quotation.revisionNumber})
                </Link>
              </>
            ) : null}
          </p>
        </div>

        <Button
          type="button"
          size="sm"
          onClick={() =>
            downloadPortalFile(`/portal/orders/${order.id}/pdf`, `${order.orderNumber}.pdf`).catch(
              (err) =>
                pushToast({
                  title: 'PDF download failed',
                  message: err instanceof Error ? err.message : 'Unable to download PDF',
                  tone: 'error',
                }),
            )
          }
        >
          <Download className="h-4 w-4" />
          <span>Download Order Confirmation PDF</span>
        </Button>
      </div>

      {/* Fulfillment Progress Tracker */}
      <Card>
        <CardHeader>
          <span className="flex items-center gap-2 font-bold text-jd-navy">
            <ClipboardList className="h-4 w-4 text-jd-blue" />
            <span>Fulfillment Progress Tracker</span>
          </span>
        </CardHeader>
        <CardContent>
          {order.orderStatus === 'on_hold' || order.orderStatus === 'cancelled' ? (
            <div
              className={`rounded border p-3 text-xs font-semibold ${
                order.orderStatus === 'cancelled'
                  ? 'border-red-200 bg-red-50 text-red-900'
                  : 'border-amber-200 bg-amber-50 text-amber-900'
              }`}
            >
              Order Status: {ORDER_STATUS_LABELS[order.orderStatus]}
              {order.cancellationReason ? ` — ${order.cancellationReason}` : ''}
            </div>
          ) : (
            <div className="grid gap-2 sm:grid-cols-7">
              {PROGRESS_STAGES.map((st, idx) => {
                const reached = currentRank >= idx;
                return (
                  <div
                    key={st}
                    className={`rounded-xl border p-3 text-center text-[11px] font-bold transition-all ${
                      reached
                        ? 'border-jd-sky/60 bg-jd-ice text-jd-deep shadow-xs'
                        : 'border-jd-border bg-white text-jd-muted/70'
                    }`}
                  >
                    <CheckCircle2
                      className={`mx-auto mb-1.5 h-4 w-4 ${
                        reached ? 'text-jd-blue' : 'text-jd-border'
                      }`}
                    />
                    <span>{ORDER_STATUS_LABELS[st]}</span>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Commercial Snapshot Items & Terms */}
      <Card>
        <CardHeader>
          <span className="flex items-center gap-2 font-bold text-jd-navy">
            <Lock className="h-4 w-4 text-jd-gold" />
            <span>Agreed Commercial Snapshot</span>
          </span>
        </CardHeader>
        <CardContent className="space-y-4 text-xs">
          <div className="overflow-x-auto rounded-2xl border border-jd-border">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-jd-border bg-jd-ice/85 text-jd-deep">
                <tr>
                  <th className="px-4 py-3 font-bold uppercase">Commodity &amp; Grade</th>
                  <th className="px-4 py-3 font-bold uppercase">Packaging</th>
                  <th className="px-4 py-3 text-right font-bold uppercase">Quantity</th>
                  <th className="px-4 py-3 text-right font-bold uppercase">Unit Price</th>
                  <th className="px-4 py-3 text-right font-bold uppercase">Line Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {order.commercialSnapshot.items.map((it, i) => (
                  <tr key={`${it.productName}-${i}`}>
                    <td className="px-3 py-2.5">
                      <strong className="text-jd-navy">{it.productName}</strong> — {it.grade}
                      {it.specifications ? (
                        <p className="text-[11px] text-jd-ink/65">{it.specifications}</p>
                      ) : null}
                    </td>
                    <td className="px-3 py-2.5">{it.packaging}</td>
                    <td className="px-3 py-2.5 text-right">
                      {it.quantity} {it.unit}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono">
                      {formatMoney(it.unitPrice, order.currency)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono font-bold text-jd-navy">
                      {formatMoney(it.lineTotal, order.currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1 rounded border border-slate-200 p-3">
              <p className="font-bold text-jd-navy uppercase">Commercial &amp; Payment Terms</p>
              <p className="text-jd-ink/85">{order.paymentTerms}</p>
              {order.poReference ? (
                <p>
                  PO Ref: <strong className="font-mono">{order.poReference}</strong>
                </p>
              ) : null}
              {order.proformaInvoiceRef ? (
                <p>
                  Proforma Ref: <strong className="font-mono">{order.proformaInvoiceRef}</strong>
                </p>
              ) : null}
              {order.deliveryTerms ? <p>Delivery: {order.deliveryTerms}</p> : null}
            </div>
            <div className="space-y-1.5 rounded border border-slate-200 bg-jd-bg p-3 font-mono">
              <div className="flex justify-between">
                <span>Subtotal:</span>
                <strong>{formatMoney(order.subtotal, order.currency)}</strong>
              </div>
              <div className="flex justify-between">
                <span>Charges (Pack / Freight / Ins.):</span>
                <span>{formatMoney(order.chargesTotal, order.currency)}</span>
              </div>
              <div className="flex justify-between border-t border-slate-300 pt-1.5 text-sm text-jd-navy">
                <strong>Order Total:</strong>
                <strong>{formatMoney(order.totalAmount, order.currency)}</strong>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Payment Status & History */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex items-center justify-between">
            <span className="flex items-center gap-2 font-bold text-jd-navy">
              <CreditCard className="h-4 w-4 text-jd-blue" />
              <span>Payment Status &amp; Ledger</span>
            </span>
            <Badge tone={PAYMENT_STATUS_TONES[order.paymentStatus]}>
              {PAYMENT_STATUS_LABELS[order.paymentStatus]}
            </Badge>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded border border-emerald-200 bg-emerald-50 p-3">
                <span className="text-emerald-800">Verified Paid</span>
                <p className="font-mono text-base font-bold text-emerald-700">
                  {formatMoney(order.paymentSummary.totalPaid, order.currency)}
                </p>
              </div>
              <div className="rounded border border-amber-200 bg-amber-50 p-3">
                <span className="text-amber-800">Outstanding</span>
                <p className="font-mono text-base font-bold text-amber-800">
                  {formatMoney(order.paymentSummary.outstandingAmount, order.currency)}
                </p>
              </div>
            </div>

            {(order.payments ?? []).length === 0 ? (
              <p className="text-jd-ink/65">No payments recorded against this order yet.</p>
            ) : (
              <div className="space-y-2">
                {(order.payments ?? []).map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between rounded border border-slate-200 px-3 py-2"
                  >
                    <div>
                      <strong>{PAYMENT_TYPE_LABELS[p.type]}</strong>
                      <p className="text-[11px] text-jd-ink/65">
                        {p.reference ? `Ref: ${p.reference} • ` : ''}
                        {formatDateShort(p.paidAt ?? p.createdAt)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-mono font-bold text-jd-navy">
                        {formatMoney(p.paidAmount || p.amount, p.currency)}
                      </p>
                      <Badge tone={p.verified ? 'success' : 'warning'}>
                        {p.verified ? 'Verified' : 'Pending Verification'}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Authorized Documents & Status History */}
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <span className="flex items-center gap-2 font-bold text-jd-navy">
                <FileText className="h-4 w-4 text-jd-gold" />
                <span>Authorized Order Documents ({order.documents.length})</span>
              </span>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              {order.documents.length === 0 ? (
                <p className="text-jd-ink/65">
                  Use Download Order Confirmation PDF above or check back once shipping documents are issued.
                </p>
              ) : (
                order.documents.map((d) => (
                  <div
                    key={d.id}
                    className="flex items-center justify-between gap-2 rounded border border-slate-200 px-3 py-2"
                  >
                    <div>
                      <p className="font-semibold text-jd-navy">{d.title}</p>
                      <p className="text-[11px] text-jd-ink/65">
                        {ORDER_DOC_CATEGORY_LABELS[d.category]} &bull; {d.originalFilename}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        downloadPortalFile(
                          `/portal/orders/${order.id}/documents/${d.id}/download`,
                          d.originalFilename,
                        ).catch((err) =>
                          pushToast({
                            title: 'Download failed',
                            message: err instanceof Error ? err.message : 'Unable to download',
                            tone: 'error',
                          }),
                        )
                      }
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Download</span>
                    </Button>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <span className="flex items-center gap-2 font-bold text-jd-navy">
                <Ship className="h-4 w-4 text-jd-blue" />
                <span>Linked Shipments &amp; Tracking ({shipments.length})</span>
              </span>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              {shipments.length === 0 ? (
                <p className="text-jd-ink/65">
                  No vessel or container shipment scheduled against this order yet.
                </p>
              ) : (
                shipments.map((sh) => (
                  <div
                    key={sh.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-200 bg-jd-bg px-3 py-2"
                  >
                    <div>
                      <Link
                        href={`/shipments/${sh.id}`}
                        className="font-mono font-bold text-jd-blue hover:underline"
                      >
                        {sh.shipmentNumber}
                      </Link>
                      <p className="text-[11px] text-jd-ink/65">
                        {sh.portOfLoading} &rarr; {sh.destinationPort}
                        {sh.billOfLadingNumber ? ` • B/L: ${sh.billOfLadingNumber}` : ''}
                      </p>
                    </div>
                    <Badge tone={SHIPMENT_STATUS_TONES[sh.status]}>
                      {SHIPMENT_STATUS_LABELS[sh.status]}
                    </Badge>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <span className="font-bold text-jd-navy">Order Status Updates</span>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              {order.statusHistory.map((h, i) => (
                <div
                  key={`${h.status}-${i}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-200 bg-jd-bg px-3 py-2"
                >
                  <div>
                    <Badge tone={ORDER_STATUS_TONES[h.status]}>
                      {ORDER_STATUS_LABELS[h.status]}
                    </Badge>
                    {h.note ? <span className="ml-2 text-jd-ink/80">{h.note}</span> : null}
                  </div>
                  <span className="text-[11px] text-jd-ink/60">{formatDateTime(h.changedAt)}</span>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

export default function PortalOrderDetailPage() {
  return (
    <PortalShell>
      <PortalOrderDetailContent />
    </PortalShell>
  );
}
