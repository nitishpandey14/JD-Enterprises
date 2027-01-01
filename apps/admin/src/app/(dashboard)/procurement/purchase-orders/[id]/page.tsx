'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  ArrowLeft,
  CheckCircle2,
  ClipboardCheck,
  CreditCard,
  Download,
  Edit3,
  PackageCheck,
  Printer,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { ApiClientError, createApiClient } from '@jd/api-client';
import {
  PAYMENT_TYPES,
  PERMISSIONS,
  PURCHASE_ORDER_STATUSES,
  type GoodsReceiptDto,
  type PaymentType,
  type PurchaseOrderDto,
  type PurchaseOrderStatus,
} from '@jd/shared';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  EmptyState,
  FormField,
  Input,
  LoadingState,
  Modal,
  Select,
  Textarea,
  useToast,
} from '@jd/ui';
import { useAdminAuth } from '@/lib/auth-context';
import { formatDateShort, formatDateTime } from '@/lib/crm-types';
import {
  PAYMENT_STATUS_LABELS,
  PAYMENT_STATUS_TONES,
  PAYMENT_TYPE_LABELS,
} from '@/lib/order-types';
import {
  PO_APPROVAL_LABELS,
  PO_APPROVAL_TONES,
  PO_STATUS_TONES,
  PURCHASE_ORDER_STATUS_LABELS,
  QC_RESULT_LABELS,
  QC_RESULT_TONES,
} from '@/lib/procurement-types';
import { downloadAuthenticatedPdf, formatMoney } from '@/lib/rfq-quotation-types';

export default function AdminPurchaseOrderDetailPage() {
  const params = useParams<{ id: string }>();
  const poId = String(params.id);
  const router = useRouter();
  const { hasPermission } = useAdminAuth();
  const { pushToast } = useToast();

  const canWrite = hasPermission(PERMISSIONS.PROCUREMENTS_WRITE);
  const canApprove = hasPermission(PERMISSIONS.PROCUREMENTS_APPROVE);
  const canRecordPay =
    hasPermission(PERMISSIONS.PAYMENTS_WRITE) || hasPermission(PERMISSIONS.FINANCE_WRITE);

  const [po, setPo] = useState<PurchaseOrderDto | null>(null);
  const [grns, setGrns] = useState<GoodsReceiptDto[]>([]);
  const [loading, setLoading] = useState(true);

  const [approvalNote, setApprovalNote] = useState('');
  const [nextStatus, setNextStatus] = useState<PurchaseOrderStatus>('issued');
  const [statusNote, setStatusNote] = useState('');
  const [generatingPdf, setGeneratingPdf] = useState(false);

  // Revise modal
  const [reviseOpen, setReviseOpen] = useState(false);
  const [revisionNote, setRevisionNote] = useState('');
  const [revPaymentTerms, setRevPaymentTerms] = useState('');
  const [revDeliveryTerms, setRevDeliveryTerms] = useState('');
  const [savingRevision, setSavingRevision] = useState(false);

  // Record Goods Receipt modal
  const [grnOpen, setGrnOpen] = useState(false);
  const [grnNotes, setGrnNotes] = useState('');
  const [grnQuantities, setGrnQuantities] = useState<Record<number, string>>({});
  const [grnLocation, setGrnLocation] = useState('Bhopal Main Warehouse');
  const [savingGrn, setSavingGrn] = useState(false);

  // Record Supplier Payment modal
  const [payOpen, setPayOpen] = useState(false);
  const [payType, setPayType] = useState<PaymentType>('advance');
  const [payAmount, setPayAmount] = useState('');
  const [payPaidAmount, setPayPaidAmount] = useState('');
  const [payInvoiceRef, setPayInvoiceRef] = useState('');
  const [payMethod, setPayMethod] = useState('NEFT / RTGS Bank Transfer');
  const [payReference, setPayReference] = useState('');
  const [payVerified, setPayVerified] = useState(false);
  const [payNotes, setPayNotes] = useState('');
  const [savingPay, setSavingPay] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const api = createApiClient();
      const [poRes, grnRes] = await Promise.all([
        api.request<PurchaseOrderDto>(`/admin/procurement/purchase-orders/${poId}`, {
          cache: 'no-store',
        }),
        api.request<GoodsReceiptDto[]>(
          `/admin/procurement/goods-receipts?purchaseOrderId=${poId}`,
          { cache: 'no-store' },
        ),
      ]);
      setPo(poRes);
      setGrns(grnRes);
      setNextStatus(poRes.status);
      setRevPaymentTerms(poRes.paymentTerms);
      setRevDeliveryTerms(poRes.deliveryTerms);
      const defaultQtyMap: Record<number, string> = {};
      poRes.items.forEach((it, idx) => {
        defaultQtyMap[idx] = String(it.quantity);
      });
      setGrnQuantities(defaultQtyMap);
      setPayAmount(String(poRes.paymentSummary.outstandingAmount || poRes.totalAmount));
      setPayPaidAmount(String(poRes.paymentSummary.outstandingAmount || poRes.totalAmount));
    } catch (err) {
      pushToast({
        title: 'Failed to load Purchase Order',
        message: err instanceof ApiClientError ? err.message : 'Unable to fetch PO details',
        tone: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [poId, pushToast]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleSubmitForApproval() {
    if (!po) return;
    try {
      const api = createApiClient();
      const updated = await api.request<PurchaseOrderDto>(
        `/admin/procurement/purchase-orders/${po.id}/submit-approval`,
        { method: 'POST', body: '{}' },
      );
      setPo(updated);
      pushToast({ title: 'Submitted PO for approval', tone: 'success' });
    } catch (err) {
      pushToast({
        title: 'Submission failed',
        message: err instanceof ApiClientError ? err.message : 'Unable to submit PO',
        tone: 'error',
      });
    }
  }

  async function handleApprovePo(decision: 'approved' | 'rejected', issueImmediately: boolean) {
    if (!po) return;
    try {
      const api = createApiClient();
      const updated = await api.request<PurchaseOrderDto>(
        `/admin/procurement/purchase-orders/${po.id}/approve`,
        {
          method: 'POST',
          body: JSON.stringify({
            decision,
            issueImmediately,
            note: approvalNote.trim() || undefined,
          }),
        },
      );
      setPo(updated);
      setApprovalNote('');
      pushToast({
        title:
          decision === 'approved'
            ? issueImmediately
              ? 'PO Approved & Issued'
              : 'PO Approved'
            : 'PO Rejected back to Draft',
        tone: decision === 'approved' ? 'success' : 'warning',
      });
    } catch (err) {
      pushToast({
        title: 'Approval update failed',
        message: err instanceof ApiClientError ? err.message : 'Unable to approve PO',
        tone: 'error',
      });
    }
  }

  async function handleStatusChange(e: FormEvent) {
    e.preventDefault();
    if (!po) return;
    try {
      const api = createApiClient();
      const updated = await api.request<PurchaseOrderDto>(
        `/admin/procurement/purchase-orders/${po.id}/status`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            status: nextStatus,
            note: statusNote.trim() || undefined,
          }),
        },
      );
      setPo(updated);
      setStatusNote('');
      pushToast({ title: 'PO status updated', tone: 'success' });
    } catch (err) {
      pushToast({
        title: 'Status change failed',
        message: err instanceof ApiClientError ? err.message : 'Unable to update status',
        tone: 'error',
      });
    }
  }

  async function handleGeneratePdf() {
    if (!po) return;
    setGeneratingPdf(true);
    try {
      const api = createApiClient();
      await api.request(`/admin/procurement/purchase-orders/${po.id}/generate-pdf`, {
        method: 'POST',
        body: '{}',
      });
      await load();
      pushToast({ title: 'Branded Purchase Order PDF generated', tone: 'success' });
    } catch (err) {
      pushToast({
        title: 'PDF generation failed',
        message: err instanceof ApiClientError ? err.message : 'Unable to generate PDF',
        tone: 'error',
      });
    } finally {
      setGeneratingPdf(false);
    }
  }

  async function handleRevisePo(e: FormEvent) {
    e.preventDefault();
    if (!po || !revisionNote.trim()) return;
    setSavingRevision(true);
    try {
      const api = createApiClient();
      const updated = await api.request<PurchaseOrderDto>(
        `/admin/procurement/purchase-orders/${po.id}/revise`,
        {
          method: 'POST',
          body: JSON.stringify({
            revisionNote: revisionNote.trim(),
            paymentTerms: revPaymentTerms.trim(),
            deliveryTerms: revDeliveryTerms.trim(),
          }),
        },
      );
      setPo(updated);
      setReviseOpen(false);
      setRevisionNote('');
      pushToast({
        title: `Created Purchase Order Revision R${updated.revisionNumber}`,
        tone: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'Revision failed',
        message: err instanceof ApiClientError ? err.message : 'Unable to revise PO',
        tone: 'error',
      });
    } finally {
      setSavingRevision(false);
    }
  }

  async function handleRecordGrn(e: FormEvent) {
    e.preventDefault();
    if (!po) return;
    setSavingGrn(true);
    try {
      const api = createApiClient();
      const created = await api.request<GoodsReceiptDto>(
        `/admin/procurement/purchase-orders/${po.id}/goods-receipts`,
        {
          method: 'POST',
          body: JSON.stringify({
            items: po.items.map((_, idx) => ({
              poItemIndex: idx,
              receivedQuantity: Number(grnQuantities[idx] ?? 0),
              acceptedQuantity: 0,
              rejectedQuantity: 0,
              storageLocation: grnLocation.trim() || 'Bhopal Main Warehouse',
            })),
            notes: grnNotes.trim() || undefined,
          }),
        },
      );
      setGrnOpen(false);
      setGrnNotes('');
      pushToast({
        title: `Goods Receipt ${created.grnNumber} created — awaiting QC inspection`,
        tone: 'success',
      });
      await load();
    } catch (err) {
      pushToast({
        title: 'Goods Receipt failed',
        message: err instanceof ApiClientError ? err.message : 'Ensure PO is approved/issued',
        tone: 'error',
      });
    } finally {
      setSavingGrn(false);
    }
  }

  async function handleRecordPayment(e: FormEvent) {
    e.preventDefault();
    if (!po) return;
    setSavingPay(true);
    try {
      const api = createApiClient();
      const updated = await api.request<PurchaseOrderDto>(
        `/admin/procurement/purchase-orders/${po.id}/payments`,
        {
          method: 'POST',
          body: JSON.stringify({
            type: payType,
            amount: Number(payAmount),
            paidAmount: Number(payPaidAmount) || 0,
            invoiceNumber: payInvoiceRef.trim() || undefined,
            method: payMethod.trim() || undefined,
            reference: payReference.trim() || undefined,
            verified: payVerified,
            notes: payNotes.trim() || undefined,
          }),
        },
      );
      setPo(updated);
      setPayOpen(false);
      setPayInvoiceRef('');
      setPayReference('');
      setPayNotes('');
      pushToast({
        title: payVerified
          ? 'Verified supplier payment recorded'
          : 'Unverified payment draft logged (awaiting verification)',
        tone: payVerified ? 'success' : 'info',
      });
    } catch (err) {
      pushToast({
        title: 'Payment entry failed',
        message: err instanceof ApiClientError ? err.message : 'Verify amounts & fields',
        tone: 'error',
      });
    } finally {
      setSavingPay(false);
    }
  }

  async function handleVerifyPayment(paymentId: string) {
    if (!po) return;
    try {
      const api = createApiClient();
      const updated = await api.request<PurchaseOrderDto>(
        `/admin/procurement/purchase-orders/${po.id}/payments/${paymentId}/verify`,
        { method: 'PATCH', body: '{}' },
      );
      setPo(updated);
      pushToast({ title: 'Supplier payment verified & reconciled', tone: 'success' });
    } catch (err) {
      pushToast({
        title: 'Verification failed',
        message: err instanceof ApiClientError ? err.message : 'Unable to verify payment',
        tone: 'error',
      });
    }
  }

  if (loading && !po) {
    return <LoadingState label="Loading Purchase Order cockpit..." />;
  }

  if (!po) {
    return (
      <EmptyState
        title="Purchase Order not found"
        description="The requested PO could not be loaded."
      />
    );
  }

  const canReceiveGoods =
    po.status !== 'draft' && po.status !== 'pending_approval' && po.status !== 'cancelled';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-jd-border pb-5">
        <div>
          <Link
            href="/procurement/purchase-orders"
            className="mb-2 inline-flex items-center gap-1.5 text-xs font-bold text-jd-blue hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Purchase Orders
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-extrabold text-jd-deep">{po.poNumber}</h1>
            <Badge tone="ice">Rev R{po.revisionNumber}</Badge>
            <Badge tone={PO_APPROVAL_TONES[po.approvalStatus]}>
              {PO_APPROVAL_LABELS[po.approvalStatus]}
            </Badge>
            <Badge tone={PO_STATUS_TONES[po.status]}>
              {PURCHASE_ORDER_STATUS_LABELS[po.status]}
            </Badge>
            <Badge tone={PAYMENT_STATUS_TONES[po.paymentStatus]}>
              {PAYMENT_STATUS_LABELS[po.paymentStatus]}
            </Badge>
          </div>
          <p className="mt-1 text-sm text-jd-muted">
            Supplier:{' '}
            <Link
              href={`/suppliers/${po.supplier.id}`}
              className="font-bold text-jd-blue hover:underline"
            >
              {po.supplier.companyName}
            </Link>{' '}
            ({po.supplier.location}, {po.supplier.state})
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {canWrite ? (
            <Button size="sm" variant="outline" onClick={() => setReviseOpen(true)}>
              <Edit3 className="h-3.5 w-3.5" /> Create Revision
            </Button>
          ) : null}
          <Button
            size="sm"
            variant="outline"
            disabled={generatingPdf}
            onClick={handleGeneratePdf}
          >
            <Printer className="h-3.5 w-3.5" />
            {generatingPdf ? 'Generating...' : 'Generate PO PDF'}
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              downloadAuthenticatedPdf(
                `/admin/procurement/purchase-orders/${po.id}/pdf`,
                `${po.poNumber}-R${po.revisionNumber}.pdf`,
              )
            }
          >
            <Download className="h-3.5 w-3.5" /> Download PDF
          </Button>
          {canWrite && canReceiveGoods ? (
            <Button size="sm" onClick={() => setGrnOpen(true)}>
              <PackageCheck className="h-3.5 w-3.5" /> Record Goods Receipt
            </Button>
          ) : null}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-8">
          {/* Commercial Line Items */}
          <Card surface="dimensional">
            <CardHeader className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-extrabold text-jd-deep">PO Line Items &amp; Commercial Terms</h2>
              <span className="font-mono text-lg font-extrabold text-jd-deep">
                {formatMoney(po.totalAmount, po.currency)}
              </span>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-jd-border text-sm">
                  <thead className="bg-jd-ice/80 text-left text-[11px] font-bold tracking-wider text-jd-deep uppercase">
                    <tr>
                      <th className="px-4 py-3">Commodity / Grade</th>
                      <th className="px-4 py-3">Packaging</th>
                      <th className="px-4 py-3 text-right">Qty</th>
                      <th className="px-4 py-3 text-right">Rate</th>
                      <th className="px-4 py-3 text-right">Line Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-jd-border/70">
                    {po.items.map((it, idx) => (
                      <tr key={idx}>
                        <td className="px-4 py-3">
                          <div className="font-bold text-jd-deep">{it.productName}</div>
                          <div className="text-xs text-jd-muted">{it.grade}</div>
                        </td>
                        <td className="px-4 py-3 text-xs text-jd-muted">{it.packaging}</td>
                        <td className="px-4 py-3 text-right font-mono font-bold text-jd-deep">
                          {it.quantity} {it.unit}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-jd-ink">
                          {formatMoney(it.unitPrice, po.currency)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-bold text-jd-deep">
                          {formatMoney(it.lineTotal, po.currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="grid gap-4 rounded-2xl border border-jd-border bg-jd-ice/45 p-4 text-xs sm:grid-cols-2">
                <div>
                  <span className="font-bold text-jd-blue uppercase">Delivery Terms</span>
                  <p className="mt-0.5 font-semibold text-jd-deep">{po.deliveryTerms}</p>
                </div>
                <div>
                  <span className="font-bold text-jd-blue uppercase">Payment Terms</span>
                  <p className="mt-0.5 font-semibold text-jd-deep">{po.paymentTerms}</p>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Supplier Payment Tracking & Reconciliation */}
          <Card surface="dimensional">
            <CardHeader className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="flex items-center gap-2 font-extrabold text-jd-deep">
                  <CreditCard className="h-4 w-4 text-jd-blue" />
                  Supplier Outbound Payments &amp; Reconciliation
                </h2>
                <p className="text-xs text-jd-muted">
                  Only verified payment records count toward reconciled supplier balance.
                </p>
              </div>
              {canRecordPay ? (
                <Button size="sm" variant="outline" onClick={() => setPayOpen(true)}>
                  Record Payment / Invoice
                </Button>
              ) : null}
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-jd-border bg-jd-ice/50 p-3">
                  <p className="text-[10px] font-bold text-jd-muted uppercase">PO Value</p>
                  <p className="mt-1 font-mono text-sm font-extrabold text-jd-deep">
                    {formatMoney(po.paymentSummary.totalPoValue, po.currency)}
                  </p>
                </div>
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3">
                  <p className="text-[10px] font-bold text-emerald-700 uppercase">Verified Paid</p>
                  <p className="mt-1 font-mono text-sm font-extrabold text-emerald-800">
                    {formatMoney(po.paymentSummary.totalPaid, po.currency)}
                  </p>
                </div>
                <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3">
                  <p className="text-[10px] font-bold text-amber-800 uppercase">
                    Unverified Drafts
                  </p>
                  <p className="mt-1 font-mono text-sm font-extrabold text-amber-900">
                    {formatMoney(po.paymentSummary.unverifiedPending, po.currency)}
                  </p>
                </div>
                <div className="rounded-xl border border-jd-border bg-white p-3">
                  <p className="text-[10px] font-bold text-jd-muted uppercase">Outstanding</p>
                  <p className="mt-1 font-mono text-sm font-extrabold text-jd-deep">
                    {formatMoney(po.paymentSummary.outstandingAmount, po.currency)}
                  </p>
                </div>
              </div>

              {(po.payments ?? []).length === 0 ? (
                <p className="text-sm text-jd-muted">No supplier payment entries logged yet.</p>
              ) : (
                <div className="space-y-2">
                  {(po.payments ?? []).map((pay) => (
                    <div
                      key={pay.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-jd-border p-3.5 text-xs"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-jd-deep">
                            {PAYMENT_TYPE_LABELS[pay.type]}
                          </span>
                          <Badge tone={pay.verified ? 'success' : 'warning'}>
                            {pay.verified ? 'Verified' : 'Pending Verification'}
                          </Badge>
                          {pay.invoiceNumber ? (
                            <span className="font-mono text-jd-muted">
                              Inv: {pay.invoiceNumber}
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-1 text-jd-muted">
                          {pay.method ?? 'Bank Transfer'}
                          {pay.reference ? ` • Ref: ${pay.reference}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-mono text-sm font-extrabold text-jd-deep">
                          {formatMoney(pay.paidAmount || pay.amount, pay.currency)}
                        </span>
                        {!pay.verified && canRecordPay ? (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleVerifyPayment(pay.id)}
                          >
                            Verify Now
                          </Button>
                        ) : null}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Linked Goods Receipts & QC Status */}
          <Card surface="dimensional">
            <CardHeader className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 font-extrabold text-jd-deep">
                <ClipboardCheck className="h-4 w-4 text-jd-blue" />
                Goods Receipts &amp; Quality Control ({grns.length})
              </h2>
              <Button
                size="sm"
                variant="outline"
                onClick={() => router.push('/procurement/goods-receipts')}
              >
                Open QC Workbench
              </Button>
            </CardHeader>
            <CardContent>
              {grns.length === 0 ? (
                <p className="text-sm text-jd-muted">
                  No goods received against this PO yet. Record receipt upon arrival at warehouse.
                </p>
              ) : (
                <div className="space-y-3">
                  {grns.map((grn) => (
                    <div
                      key={grn.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-jd-border bg-jd-ice/35 p-4 text-xs"
                    >
                      <div>
                        <p className="font-mono text-sm font-bold text-jd-deep">
                          {grn.grnNumber}
                        </p>
                        <p className="text-jd-muted">
                          Received {formatDateShort(grn.receivedDate)} &bull;{' '}
                          {grn.items
                            .map(
                              (it) =>
                                `${it.productName}: Rec ${it.receivedQuantity} / Acc ${it.acceptedQuantity} / Rej ${it.rejectedQuantity} ${it.unit}`,
                            )
                            .join('; ')}
                        </p>
                      </div>
                      <Badge tone={QC_RESULT_TONES[grn.qualityInspection.overallResult]}>
                        {QC_RESULT_LABELS[grn.qualityInspection.overallResult]}
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Revision & Activity History */}
          <Card>
            <CardHeader>
              <h2 className="font-extrabold text-jd-deep">
                Revisions ({po.revisions.length}) &amp; Audit Trail
              </h2>
            </CardHeader>
            <CardContent className="space-y-4">
              {po.revisions.length > 0 ? (
                <div className="space-y-2 rounded-xl border border-jd-border bg-jd-ice/45 p-3 text-xs">
                  {po.revisions.map((rev) => (
                    <div key={rev.revisionNumber} className="flex justify-between gap-2">
                      <span>
                        <strong className="text-jd-deep">R{rev.revisionNumber}:</strong>{' '}
                        {rev.revisionNote || 'Snapshot preserved'} ({rev.revisedByName})
                      </span>
                      <span className="font-mono font-bold text-jd-deep">
                        {formatMoney(rev.totalAmount, rev.currency)}
                      </span>
                    </div>
                  ))}
                </div>
              ) : null}
              <ul className="space-y-2.5 border-l-2 border-jd-border pl-4 text-sm">
                {[...po.activities].reverse().map((act) => (
                  <li key={act.id}>
                    <p className="font-semibold text-jd-deep">{act.summary}</p>
                    <p className="text-xs text-jd-muted">
                      {act.actorName ?? 'System'} &bull; {formatDateTime(act.createdAt)}
                    </p>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </div>

        {/* Right column: Approval & Status Controls */}
        <div className="space-y-6 lg:col-span-4">
          <Card surface="ice">
            <CardHeader>
              <h2 className="flex items-center gap-2 font-extrabold text-jd-deep">
                <ShieldCheck className="h-4 w-4 text-jd-blue" />
                Purchase Order Approval
              </h2>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              {po.status === 'draft' && canWrite ? (
                <Button size="sm" className="w-full" onClick={handleSubmitForApproval}>
                  Submit PO for Internal Approval
                </Button>
              ) : null}

              {canApprove ? (
                <div className="space-y-2 border-t border-jd-border pt-3">
                  <FormField id="po-app-note" label="Approval Remark">
                    <Input
                      id="po-app-note"
                      value={approvalNote}
                      onChange={(e) => setApprovalNote(e.target.value)}
                      placeholder="Approved for immediate dispatch..."
                    />
                  </FormField>
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      size="sm"
                      onClick={() => handleApprovePo('approved', true)}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Approve &amp; Issue
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() => handleApprovePo('rejected', false)}
                    >
                      <XCircle className="h-3.5 w-3.5" /> Reject
                    </Button>
                  </div>
                </div>
              ) : null}
            </CardContent>
          </Card>

          {canWrite ? (
            <Card surface="dimensional">
              <CardHeader>
                <h2 className="font-extrabold text-jd-deep">Update PO Status</h2>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleStatusChange} className="space-y-3">
                  <FormField id="po-st-sel" label="PO Lifecycle Status">
                    <Select
                      id="po-st-sel"
                      value={nextStatus}
                      onChange={(e) => setNextStatus(e.target.value as PurchaseOrderStatus)}
                    >
                      {PURCHASE_ORDER_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {PURCHASE_ORDER_STATUS_LABELS[st]}
                        </option>
                      ))}
                    </Select>
                  </FormField>
                  <FormField id="po-st-note" label="Transition Note">
                    <Input
                      id="po-st-note"
                      value={statusNote}
                      onChange={(e) => setStatusNote(e.target.value)}
                    />
                  </FormField>
                  <Button type="submit" size="sm" variant="outline" className="w-full">
                    Update PO Status
                  </Button>
                </form>
              </CardContent>
            </Card>
          ) : null}
        </div>
      </div>

      {/* Revise PO Modal */}
      <Modal
        open={reviseOpen}
        onClose={() => setReviseOpen(false)}
        title={`Revise Purchase Order ${po.poNumber}`}
      >
        <form onSubmit={handleRevisePo} className="space-y-3">
          <FormField id="rev-del" label="Delivery Terms">
            <Input
              id="rev-del"
              value={revDeliveryTerms}
              onChange={(e) => setRevDeliveryTerms(e.target.value)}
            />
          </FormField>
          <FormField id="rev-pay" label="Payment Terms">
            <Input
              id="rev-pay"
              value={revPaymentTerms}
              onChange={(e) => setRevPaymentTerms(e.target.value)}
            />
          </FormField>
          <FormField id="rev-note" label="Revision Note" required>
            <Textarea
              id="rev-note"
              rows={2}
              value={revisionNote}
              onChange={(e) => setRevisionNote(e.target.value)}
              placeholder="Updated delivery window / inspection terms..."
              required
            />
          </FormField>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setReviseOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={savingRevision}>
              {savingRevision ? 'Saving Revision...' : 'Save New Revision'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Record Goods Receipt Modal */}
      <Modal
        open={grnOpen}
        onClose={() => setGrnOpen(false)}
        title={`Record Goods Receipt — ${po.poNumber}`}
        description="Goods Receipts enter Pending QC Inspection status. Stock increases only after Quality Control inspection."
        className="max-w-xl"
      >
        <form onSubmit={handleRecordGrn} className="space-y-4">
          <div className="space-y-2 rounded-2xl border border-jd-border bg-jd-ice/50 p-4">
            {po.items.map((it, idx) => (
              <div
                key={idx}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-jd-border bg-white p-3"
              >
                <div>
                  <p className="text-sm font-bold text-jd-deep">{it.productName}</p>
                  <p className="text-xs text-jd-muted">
                    Ordered: {it.quantity} {it.unit} ({it.grade})
                  </p>
                </div>
                <FormField id={`grn-q-${idx}`} label={`Received (${it.unit})`} required>
                  <Input
                    id={`grn-q-${idx}`}
                    type="number"
                    step="0.01"
                    value={grnQuantities[idx] ?? '0'}
                    onChange={(e) =>
                      setGrnQuantities((prev) => ({ ...prev, [idx]: e.target.value }))
                    }
                    className="w-32"
                    required
                  />
                </FormField>
              </div>
            ))}
          </div>
          <FormField id="grn-loc" label="Warehouse / Storage Location" required>
            <Input
              id="grn-loc"
              value={grnLocation}
              onChange={(e) => setGrnLocation(e.target.value)}
              required
            />
          </FormField>
          <FormField id="grn-notes" label="Receiving Notes (Weighbridge / Transport)">
            <Textarea
              id="grn-notes"
              rows={2}
              value={grnNotes}
              onChange={(e) => setGrnNotes(e.target.value)}
            />
          </FormField>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setGrnOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={savingGrn}>
              {savingGrn ? 'Logging GRN...' : 'Create Goods Receipt'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Record Supplier Payment Modal */}
      <Modal
        open={payOpen}
        onClose={() => setPayOpen(false)}
        title={`Record Supplier Payment — ${po.poNumber}`}
      >
        <form onSubmit={handleRecordPayment} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField id="spay-type" label="Payment Type" required>
              <Select
                id="spay-type"
                value={payType}
                onChange={(e) => setPayType(e.target.value as PaymentType)}
              >
                {PAYMENT_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {PAYMENT_TYPE_LABELS[t]}
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField id="spay-inv" label="Supplier Invoice No.">
              <Input
                id="spay-inv"
                value={payInvoiceRef}
                onChange={(e) => setPayInvoiceRef(e.target.value)}
              />
            </FormField>
            <FormField id="spay-amt" label={`Total Invoice Amount (${po.currency})`} required>
              <Input
                id="spay-amt"
                type="number"
                step="0.01"
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                required
              />
            </FormField>
            <FormField id="spay-paid" label={`Paid Amount (${po.currency})`}>
              <Input
                id="spay-paid"
                type="number"
                step="0.01"
                value={payPaidAmount}
                onChange={(e) => setPayPaidAmount(e.target.value)}
              />
            </FormField>
            <FormField id="spay-method" label="Method">
              <Input
                id="spay-method"
                value={payMethod}
                onChange={(e) => setPayMethod(e.target.value)}
              />
            </FormField>
            <FormField id="spay-ref" label="UTR / Bank Reference">
              <Input
                id="spay-ref"
                value={payReference}
                onChange={(e) => setPayReference(e.target.value)}
              />
            </FormField>
          </div>
          <label className="flex items-center gap-2 text-xs font-semibold text-jd-deep">
            <input
              type="checkbox"
              checked={payVerified}
              onChange={(e) => setPayVerified(e.target.checked)}
            />
            <span>Confirm funds paid &amp; reconciled against verified bank statement</span>
          </label>
          <FormField id="spay-notes" label="Notes">
            <Textarea
              id="spay-notes"
              rows={2}
              value={payNotes}
              onChange={(e) => setPayNotes(e.target.value)}
            />
          </FormField>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setPayOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={savingPay}>
              {savingPay ? 'Recording...' : 'Save Payment Entry'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
