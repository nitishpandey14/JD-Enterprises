'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  ArrowLeft,
  CheckCircle2,
  ClipboardList,
  CreditCard,
  Download,
  FilePlus2,
  Lock,
  Printer,
  ShieldCheck,
  Ship,
  UserCheck,
} from 'lucide-react';
import { createApiClient, ApiClientError } from '@jd/api-client';
import {
  DOCUMENT_CATEGORIES,
  ORDER_STATUS_LABELS,
  ORDER_TRANSITION_MAP,
  PAYMENT_TYPES,
  PERMISSIONS,
  type DocumentCategory,
  type DocumentVisibility,
  type OrderDto,
  type OrderStatus,
  type PaymentType,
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
import { formatDateShort, formatDateTime, type CrmStaffMemberDto } from '@/lib/crm-types';
import { downloadAuthenticatedPdf, formatMoney } from '@/lib/rfq-quotation-types';
import {
  ORDER_DOC_CATEGORY_LABELS,
  ORDER_STATUS_TONES,
  PAYMENT_STATUS_LABELS,
  PAYMENT_STATUS_TONES,
  PAYMENT_TYPE_LABELS,
} from '@/lib/order-types';

export default function AdminOrderDetailPage() {
  const params = useParams<{ id: string }>();
  const orderId = String(params.id);
  const { hasPermission } = useAdminAuth();
  const { pushToast } = useToast();

  const canWrite = hasPermission(PERMISSIONS.ORDERS_WRITE);
  const canAssign = hasPermission(PERMISSIONS.ORDERS_ASSIGN);
  const canRecordPayments =
    hasPermission(PERMISSIONS.PAYMENTS_WRITE) || hasPermission(PERMISSIONS.FINANCE_WRITE);
  const canUploadDocs =
    hasPermission(PERMISSIONS.ORDERS_WRITE) || hasPermission(PERMISSIONS.DOCUMENTS_WRITE);

  const [order, setOrder] = useState<OrderDto | null>(null);
  const [staff, setStaff] = useState<CrmStaffMemberDto[]>([]);
  const [loading, setLoading] = useState(true);

  const [nextStatus, setNextStatus] = useState<OrderStatus>('confirmed');
  const [statusNote, setStatusNote] = useState('');
  const [updatingStatus, setUpdatingStatus] = useState(false);

  const [selectedAssignee, setSelectedAssignee] = useState('');
  const [assignNote, setAssignNote] = useState('');
  const [assigning, setAssigning] = useState(false);

  const [poReference, setPoReference] = useState('');
  const [proformaInvoiceRef, setProformaInvoiceRef] = useState('');
  const [invoiceReference, setInvoiceReference] = useState('');
  const [savingMeta, setSavingMeta] = useState(false);

  const [noteText, setNoteText] = useState('');
  const [savingNote, setSavingNote] = useState(false);
  const [generatingPdf, setGeneratingPdf] = useState(false);

  // Payment modal
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [payType, setPayType] = useState<PaymentType>('advance');
  const [payAmount, setPayAmount] = useState('');
  const [payPaidAmount, setPayPaidAmount] = useState('');
  const [payInvoiceNo, setPayInvoiceNo] = useState('');
  const [payMethod, setPayMethod] = useState('Wire Transfer / TT');
  const [payReference, setPayReference] = useState('');
  const [payVerified, setPayVerified] = useState(true);
  const [payNotes, setPayNotes] = useState('');
  const [savingPayment, setSavingPayment] = useState(false);

  // Document upload modal
  const [docModalOpen, setDocModalOpen] = useState(false);
  const [docTitle, setDocTitle] = useState('');
  const [docCategory, setDocCategory] = useState<DocumentCategory>('purchase_order');
  const [docVisibility, setDocVisibility] = useState<DocumentVisibility>('buyer_authorized');
  const [docFile, setDocFile] = useState<File | null>(null);
  const [uploadingDoc, setUploadingDoc] = useState(false);

  const loadOrder = useCallback(async () => {
    setLoading(true);
    try {
      const api = createApiClient();
      const [ord, staffList] = await Promise.all([
        api.request<OrderDto>(`/admin/orders/${orderId}`, { cache: 'no-store' }),
        api.request<CrmStaffMemberDto[]>('/admin/crm/staff'),
      ]);
      setOrder(ord);
      setStaff(staffList);
      setSelectedAssignee(ord.assignedTo?.id ?? '');
      setPoReference(ord.poReference ?? '');
      setProformaInvoiceRef(ord.proformaInvoiceRef ?? '');
      setInvoiceReference(ord.invoiceReference ?? '');
      const allowed = ORDER_TRANSITION_MAP[ord.orderStatus] ?? [];
      setNextStatus(allowed[0] ?? ord.orderStatus);
    } catch (err) {
      pushToast({
        title: 'Failed to load order',
        message: err instanceof ApiClientError ? err.message : 'Unable to fetch order',
        tone: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [orderId, pushToast]);

  useEffect(() => {
    loadOrder();
  }, [loadOrder]);

  async function handleStatusUpdate(e: FormEvent) {
    e.preventDefault();
    if (!order) return;
    setUpdatingStatus(true);
    try {
      const api = createApiClient();
      const updated = await api.request<OrderDto>(`/admin/orders/${order.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus, note: statusNote.trim() || undefined }),
      });
      setOrder(updated);
      setStatusNote('');
      const allowed = ORDER_TRANSITION_MAP[updated.orderStatus] ?? [];
      setNextStatus(allowed[0] ?? updated.orderStatus);
      pushToast({
        title: 'Order Status Updated',
        message: `Order transitioned to ${ORDER_STATUS_LABELS[updated.orderStatus]}.`,
        tone: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'Status Update Rejected',
        message: err instanceof ApiClientError ? err.message : 'Invalid status transition',
        tone: 'error',
      });
    } finally {
      setUpdatingStatus(false);
    }
  }

  async function handleAssignSubmit(e: FormEvent) {
    e.preventDefault();
    if (!order) return;
    setAssigning(true);
    try {
      const api = createApiClient();
      const updated = await api.request<OrderDto>(`/admin/orders/${order.id}/assign`, {
        method: 'PATCH',
        body: JSON.stringify({
          assignedTo: selectedAssignee || null,
          note: assignNote.trim() || undefined,
        }),
      });
      setOrder(updated);
      setAssignNote('');
      pushToast({ title: 'Order assignment saved', tone: 'success' });
    } catch (err) {
      pushToast({
        title: 'Assignment Failed',
        message: err instanceof ApiClientError ? err.message : 'Unable to assign order',
        tone: 'error',
      });
    } finally {
      setAssigning(false);
    }
  }

  async function handleMetadataSave(e: FormEvent) {
    e.preventDefault();
    if (!order) return;
    setSavingMeta(true);
    try {
      const api = createApiClient();
      const updated = await api.request<OrderDto>(`/admin/orders/${order.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          poReference: poReference.trim(),
          proformaInvoiceRef: proformaInvoiceRef.trim(),
          invoiceReference: invoiceReference.trim(),
        }),
      });
      setOrder(updated);
      pushToast({ title: 'Commercial references updated', tone: 'success' });
    } catch (err) {
      pushToast({
        title: 'Update Failed',
        message: err instanceof ApiClientError ? err.message : 'Unable to save references',
        tone: 'error',
      });
    } finally {
      setSavingMeta(false);
    }
  }

  async function handleAddNote(e: FormEvent) {
    e.preventDefault();
    if (!order || !noteText.trim()) return;
    setSavingNote(true);
    try {
      const api = createApiClient();
      const updated = await api.request<OrderDto>(`/admin/orders/${order.id}/notes`, {
        method: 'POST',
        body: JSON.stringify({ note: noteText.trim() }),
      });
      setOrder(updated);
      setNoteText('');
      pushToast({ title: 'Internal note added', tone: 'success' });
    } catch (err) {
      pushToast({
        title: 'Note Failed',
        message: err instanceof ApiClientError ? err.message : 'Unable to save note',
        tone: 'error',
      });
    } finally {
      setSavingNote(false);
    }
  }

  async function handleGeneratePdf() {
    if (!order) return;
    setGeneratingPdf(true);
    try {
      const api = createApiClient();
      const res = await api.request<{ order: OrderDto; filename: string }>(
        `/admin/orders/${order.id}/generate-pdf`,
        { method: 'POST', body: '{}' },
      );
      setOrder(res.order);
      pushToast({
        title: 'Order Confirmation PDF Generated',
        message: `${res.filename} stored and authorized for buyer download.`,
        tone: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'PDF Generation Failed',
        message: err instanceof ApiClientError ? err.message : 'Unable to build PDF',
        tone: 'error',
      });
    } finally {
      setGeneratingPdf(false);
    }
  }

  async function handleRecordPayment(e: FormEvent) {
    e.preventDefault();
    if (!order) return;
    setSavingPayment(true);
    try {
      const api = createApiClient();
      const amt = Number(payAmount);
      const paid = payPaidAmount === '' ? (payVerified ? amt : 0) : Number(payPaidAmount);
      const updated = await api.request<OrderDto>(`/admin/orders/${order.id}/payments`, {
        method: 'POST',
        body: JSON.stringify({
          type: payType,
          amount: amt,
          paidAmount: paid,
          invoiceNumber: payInvoiceNo.trim() || undefined,
          method: payMethod.trim() || undefined,
          reference: payReference.trim() || undefined,
          verified: payVerified,
          notes: payNotes.trim() || undefined,
        }),
      });
      setOrder(updated);
      setPaymentModalOpen(false);
      setPayAmount('');
      setPayPaidAmount('');
      setPayInvoiceNo('');
      setPayReference('');
      setPayNotes('');
      pushToast({
        title: payVerified ? 'Verified Payment Recorded' : 'Pending Invoice / Payment Logged',
        tone: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'Payment Record Failed',
        message: err instanceof ApiClientError ? err.message : 'Unable to save payment',
        tone: 'error',
      });
    } finally {
      setSavingPayment(false);
    }
  }

  async function handleVerifyPayment(paymentId: string) {
    if (!order) return;
    try {
      const api = createApiClient();
      const updated = await api.request<OrderDto>(
        `/admin/orders/${order.id}/payments/${paymentId}/verify`,
        { method: 'PATCH', body: '{}' },
      );
      setOrder(updated);
      pushToast({ title: 'Payment Verified & Balance Updated', tone: 'success' });
    } catch (err) {
      pushToast({
        title: 'Verification Failed',
        message: err instanceof ApiClientError ? err.message : 'Unable to verify payment',
        tone: 'error',
      });
    }
  }

  async function handleUploadDocument(e: FormEvent) {
    e.preventDefault();
    if (!order || !docFile || !docTitle.trim()) return;
    setUploadingDoc(true);
    try {
      const api = createApiClient();
      const form = new FormData();
      form.append('title', docTitle.trim());
      form.append('category', docCategory);
      form.append('visibility', docVisibility);
      form.append('file', docFile);

      const updated = await api.request<OrderDto>(`/admin/orders/${order.id}/documents`, {
        method: 'POST',
        body: form,
      });
      setOrder(updated);
      setDocModalOpen(false);
      setDocTitle('');
      setDocFile(null);
      pushToast({ title: 'Order document uploaded', tone: 'success' });
    } catch (err) {
      pushToast({
        title: 'Upload Failed',
        message: err instanceof ApiClientError ? err.message : 'Unable to upload file',
        tone: 'error',
      });
    } finally {
      setUploadingDoc(false);
    }
  }

  if (loading && !order) {
    return <LoadingState label="Loading export order workbench..." />;
  }
  if (!order) {
    return <EmptyState title="Order not found" description="Requested order does not exist." />;
  }

  const allowedTransitions = ORDER_TRANSITION_MAP[order.orderStatus] ?? [];

  return (
    <div className="space-y-6">
      {/* Header Toolbar */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <Link
            href="/orders"
            className="mb-2 inline-flex items-center gap-1.5 text-xs font-semibold text-jd-blue hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Orders</span>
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
            Buyer:{' '}
            <Link href={`/crm/buyers/${order.buyer.id}`} className="font-semibold text-jd-blue underline">
              {order.buyer.companyName}
            </Link>{' '}
            ({order.destinationPort}, {order.destinationCountry || order.buyer.country})
            {order.quotation ? (
              <>
                {' '}
                &bull; Accepted Quotation:{' '}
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

        <div className="flex flex-wrap items-center gap-2">
          {canWrite ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={generatingPdf}
              onClick={handleGeneratePdf}
            >
              <Printer className="h-4 w-4" />
              <span>{generatingPdf ? 'Generating...' : 'Generate Order PDF'}</span>
            </Button>
          ) : null}
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() =>
              downloadAuthenticatedPdf(
                `/admin/orders/${order.id}/pdf`,
                `${order.orderNumber}.pdf`,
              ).catch((err) =>
                pushToast({
                  title: 'Download Failed',
                  message: err instanceof Error ? err.message : 'Unable to download PDF',
                  tone: 'error',
                }),
              )
            }
          >
            <Download className="h-4 w-4" />
            <span>Download Order PDF</span>
          </Button>
          {canWrite && order.orderStatus !== 'cancelled' ? (
            <Link href={`/shipments/new?orderId=${order.id}`}>
              <Button type="button" size="sm" variant="outline">
                <Ship className="h-4 w-4" />
                <span>Schedule Shipment</span>
              </Button>
            </Link>
          ) : null}
          {canRecordPayments ? (
            <Button
              type="button"
              size="sm"
              onClick={() => {
                setPayAmount(String(order.paymentSummary.outstandingAmount || order.totalAmount));
                setPayPaidAmount(String(order.paymentSummary.outstandingAmount || order.totalAmount));
                setPaymentModalOpen(true);
              }}
            >
              <CreditCard className="h-4 w-4" />
              <span>Record Payment / Invoice</span>
            </Button>
          ) : null}
        </div>
      </div>

      {/* Main Layout */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Left 2 Columns: Immutable Commercial Snapshot, Payments, Documents, Timeline */}
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-2 font-bold text-jd-navy">
                <Lock className="h-4 w-4 text-jd-gold" />
                <span>Immutable Commercial Snapshot</span>
              </span>
              <span className="text-xs text-jd-ink/65">
                Locked {formatDateTime(order.commercialSnapshot.capturedAt)}
              </span>
            </CardHeader>
            <CardContent className="space-y-4 text-xs">
              <div className="grid gap-3 rounded border border-slate-200 bg-jd-bg p-3 sm:grid-cols-4">
                <div>
                  <span className="text-jd-ink/60">Incoterms</span>
                  <p className="font-bold text-jd-navy">{order.commercialSnapshot.incoterm}</p>
                </div>
                <div>
                  <span className="text-jd-ink/60">Loading Port</span>
                  <p className="font-bold text-jd-navy">{order.commercialSnapshot.portOfLoading}</p>
                </div>
                <div>
                  <span className="text-jd-ink/60">Destination Port</span>
                  <p className="font-bold text-jd-navy">{order.commercialSnapshot.destinationPort}</p>
                </div>
                <div>
                  <span className="text-jd-ink/60">Currency</span>
                  <p className="font-bold text-jd-navy">{order.commercialSnapshot.currency}</p>
                </div>
              </div>

              <div className="overflow-x-auto rounded-2xl border border-jd-border">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-jd-border bg-jd-ice/85 text-jd-deep">
                    <tr>
                      <th className="px-4 py-3 font-bold uppercase">Commodity &amp; Grade / Specs</th>
                      <th className="px-4 py-3 font-bold uppercase">Packaging</th>
                      <th className="px-4 py-3 text-right font-bold uppercase">Qty</th>
                      <th className="px-4 py-3 text-right font-bold uppercase">Unit Price</th>
                      <th className="px-4 py-3 text-right font-bold uppercase">Line Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {order.commercialSnapshot.items.map((it, idx) => (
                      <tr key={`${it.productName}-${idx}`}>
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
                          {formatMoney(it.unitPrice, order.commercialSnapshot.currency)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono font-bold text-jd-navy">
                          {formatMoney(it.lineTotal, order.commercialSnapshot.currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1 rounded border border-slate-200 p-3">
                  <p className="font-bold text-jd-navy uppercase">Payment &amp; Delivery Terms</p>
                  <p className="text-jd-ink/80">{order.commercialSnapshot.paymentTerms}</p>
                  {order.deliveryTerms ? (
                    <p className="mt-1 text-jd-ink/70">Delivery: {order.deliveryTerms}</p>
                  ) : null}
                </div>
                <div className="space-y-1.5 rounded border border-slate-200 bg-jd-bg p-3 font-mono">
                  <div className="flex justify-between">
                    <span>Subtotal:</span>
                    <strong>{formatMoney(order.commercialSnapshot.subtotal, order.currency)}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span>Packaging / Freight / Ins.:</span>
                    <span>
                      {formatMoney(order.commercialSnapshot.chargesTotal, order.currency)}
                    </span>
                  </div>
                  <div className="flex justify-between border-t border-slate-300 pt-1.5 text-sm text-jd-navy">
                    <strong>Total Value:</strong>
                    <strong>{formatMoney(order.commercialSnapshot.totalAmount, order.currency)}</strong>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Payment Ledger Integration */}
          <Card>
            <CardHeader className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-2 font-bold text-jd-navy">
                <CreditCard className="h-4 w-4 text-jd-blue" />
                <span>Payment Ledger &amp; Balances</span>
              </span>
              <Badge tone={PAYMENT_STATUS_TONES[order.paymentStatus]}>
                {PAYMENT_STATUS_LABELS[order.paymentStatus]}
              </Badge>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-3 text-xs">
                <div className="rounded border border-slate-200 bg-jd-bg p-3">
                  <span className="text-jd-ink/60">Order Value</span>
                  <p className="font-mono text-base font-bold text-jd-navy">
                    {formatMoney(order.paymentSummary.totalOrderValue, order.currency)}
                  </p>
                </div>
                <div className="rounded border border-emerald-200 bg-emerald-50 p-3">
                  <span className="text-emerald-800">Verified Paid</span>
                  <p className="font-mono text-base font-bold text-emerald-700">
                    {formatMoney(order.paymentSummary.totalPaid, order.currency)}
                  </p>
                </div>
                <div className="rounded border border-amber-200 bg-amber-50 p-3">
                  <span className="text-amber-800">Outstanding Balance</span>
                  <p className="font-mono text-base font-bold text-amber-800">
                    {formatMoney(order.paymentSummary.outstandingAmount, order.currency)}
                  </p>
                </div>
              </div>

              {(order.payments ?? []).length === 0 ? (
                <p className="text-xs text-jd-ink/65">
                  No advance or balance payments recorded yet.
                </p>
              ) : (
                <div className="overflow-x-auto rounded border border-slate-200">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 bg-jd-bg font-bold text-jd-navy uppercase">
                      <tr>
                        <th className="px-3 py-2">Type &amp; Invoice #</th>
                        <th className="px-3 py-2">Method / Ref</th>
                        <th className="px-3 py-2 text-right">Amount</th>
                        <th className="px-3 py-2 text-right">Paid</th>
                        <th className="px-3 py-2">Verification</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(order.payments ?? []).map((p) => (
                        <tr key={p.id}>
                          <td className="px-3 py-2">
                            <strong>{PAYMENT_TYPE_LABELS[p.type]}</strong>
                            {p.invoiceNumber ? (
                              <p className="font-mono text-[11px] text-jd-ink/65">
                                {p.invoiceNumber}
                              </p>
                            ) : null}
                          </td>
                          <td className="px-3 py-2">
                            <div>{p.method || '—'}</div>
                            {p.reference ? (
                              <div className="font-mono text-[11px] text-jd-ink/65">
                                Ref: {p.reference}
                              </div>
                            ) : null}
                          </td>
                          <td className="px-3 py-2 text-right font-mono">
                            {formatMoney(p.amount, p.currency)}
                          </td>
                          <td className="px-3 py-2 text-right font-mono font-bold text-jd-navy">
                            {formatMoney(p.paidAmount, p.currency)}
                          </td>
                          <td className="px-3 py-2">
                            {p.verified ? (
                              <Badge tone="success">
                                Verified ({formatDateShort(p.verifiedAt ?? p.createdAt)})
                              </Badge>
                            ) : (
                              <div className="flex items-center gap-2">
                                <Badge tone="warning">Unverified</Badge>
                                {canRecordPayments && p.paidAmount > 0 ? (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => handleVerifyPayment(p.id)}
                                  >
                                    Verify
                                  </Button>
                                ) : null}
                              </div>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Order Documents */}
          <Card>
            <CardHeader className="flex items-center justify-between">
              <span className="flex items-center gap-2 font-bold text-jd-navy">
                <FilePlus2 className="h-4 w-4 text-jd-blue" />
                <span>Order Documents ({order.documents.length})</span>
              </span>
              {canUploadDocs ? (
                <Button size="sm" variant="outline" onClick={() => setDocModalOpen(true)}>
                  Upload Document
                </Button>
              ) : null}
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              {order.documents.length === 0 ? (
                <p className="text-jd-ink/65">
                  No documents uploaded yet. Generate the Order Confirmation PDF or upload PO/PI files.
                </p>
              ) : (
                order.documents.map((d) => (
                  <div
                    key={d.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-200 px-3 py-2"
                  >
                    <div>
                      <p className="font-semibold text-jd-navy">{d.title}</p>
                      <p className="text-[11px] text-jd-ink/65">
                        {ORDER_DOC_CATEGORY_LABELS[d.category]} &bull;{' '}
                        {d.visibility === 'buyer_authorized' ? 'Buyer Portal Visible' : 'Admin Only'}{' '}
                        &bull; {d.originalFilename}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        downloadAuthenticatedPdf(
                          `/admin/orders/${order.id}/documents/${d.id}/download`,
                          d.originalFilename,
                        ).catch((err) =>
                          pushToast({
                            title: 'Download Failed',
                            message: err instanceof Error ? err.message : 'Unable to download file',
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

          {/* Status History & Activity Timeline */}
          <Card>
            <CardHeader>
              <span className="font-bold text-jd-navy">
                Lifecycle Status History &amp; Activity ({order.activities.length})
              </span>
            </CardHeader>
            <CardContent className="space-y-4 text-xs">
              <div className="space-y-2">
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
                    <span className="text-[11px] text-jd-ink/65">
                      {h.changedByName} &bull; {formatDateTime(h.changedAt)}
                    </span>
                  </div>
                ))}
              </div>

              <div className="border-t border-slate-200 pt-3">
                <p className="mb-2 font-bold text-jd-navy uppercase">Audit Activity Log</p>
                <div className="space-y-1.5">
                  {[...order.activities].reverse().map((act) => (
                    <div key={act.id} className="flex justify-between gap-2 border-b border-slate-100 pb-1.5">
                      <span>{act.summary}</span>
                      <span className="shrink-0 text-[11px] text-jd-ink/60">
                        {formatDateTime(act.createdAt)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Right Sidebar: Lifecycle Actions, References, Staff Assignment, Internal Notes */}
        <div className="space-y-6">
          {canWrite ? (
            <Card>
              <CardHeader>
                <span className="flex items-center gap-2 font-bold text-jd-navy">
                  <ShieldCheck className="h-4 w-4 text-jd-blue" />
                  <span>Update Order Lifecycle Status</span>
                </span>
              </CardHeader>
              <CardContent>
                {allowedTransitions.length === 0 ? (
                  <p className="text-xs text-jd-ink/70">
                    This order is in a terminal state ({ORDER_STATUS_LABELS[order.orderStatus]}).
                  </p>
                ) : (
                  <form onSubmit={handleStatusUpdate} className="space-y-3">
                    <FormField id="ord-next-status" label="Valid Next Stage" required>
                      <Select
                        id="ord-next-status"
                        value={nextStatus}
                        onChange={(e) => setNextStatus(e.target.value as OrderStatus)}
                      >
                        {allowedTransitions.map((st) => (
                          <option key={st} value={st}>
                            {ORDER_STATUS_LABELS[st]}
                          </option>
                        ))}
                      </Select>
                    </FormField>
                    <FormField id="ord-status-note" label="Transition Note">
                      <Input
                        id="ord-status-note"
                        value={statusNote}
                        onChange={(e) => setStatusNote(e.target.value)}
                        placeholder="Mill batch allocated / quality inspection cleared..."
                      />
                    </FormField>
                    <Button type="submit" size="sm" className="w-full" disabled={updatingStatus}>
                      <CheckCircle2 className="h-4 w-4" />
                      <span>{updatingStatus ? 'Updating...' : 'Apply Status Transition'}</span>
                    </Button>
                  </form>
                )}
              </CardContent>
            </Card>
          ) : null}

          {canWrite ? (
            <Card>
              <CardHeader>
                <span className="flex items-center gap-2 font-bold text-jd-navy">
                  <ClipboardList className="h-4 w-4 text-jd-blue" />
                  <span>PO &amp; Commercial References</span>
                </span>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleMetadataSave} className="space-y-3">
                  <FormField id="edit-po" label="Purchase Order (PO) #">
                    <Input
                      id="edit-po"
                      value={poReference}
                      onChange={(e) => setPoReference(e.target.value)}
                    />
                  </FormField>
                  <FormField id="edit-pi" label="Proforma Invoice (PI) #">
                    <Input
                      id="edit-pi"
                      value={proformaInvoiceRef}
                      onChange={(e) => setProformaInvoiceRef(e.target.value)}
                    />
                  </FormField>
                  <FormField id="edit-inv" label="Commercial Invoice #">
                    <Input
                      id="edit-inv"
                      value={invoiceReference}
                      onChange={(e) => setInvoiceReference(e.target.value)}
                    />
                  </FormField>
                  <Button type="submit" size="sm" variant="outline" className="w-full" disabled={savingMeta}>
                    {savingMeta ? 'Saving...' : 'Save References'}
                  </Button>
                </form>
              </CardContent>
            </Card>
          ) : null}

          {canAssign ? (
            <Card>
              <CardHeader>
                <span className="flex items-center gap-2 font-bold text-jd-navy">
                  <UserCheck className="h-4 w-4 text-jd-blue" />
                  <span>Staff Assignment</span>
                </span>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleAssignSubmit} className="space-y-3">
                  <FormField id="ord-assignee" label="Operations / Trade Owner">
                    <Select
                      id="ord-assignee"
                      value={selectedAssignee}
                      onChange={(e) => setSelectedAssignee(e.target.value)}
                    >
                      <option value="">Unassigned</option>
                      {staff.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.fullName} ({s.roleName})
                        </option>
                      ))}
                    </Select>
                  </FormField>
                  <FormField id="ord-assign-note" label="Assignment Note">
                    <Input
                      id="ord-assign-note"
                      value={assignNote}
                      onChange={(e) => setAssignNote(e.target.value)}
                    />
                  </FormField>
                  <Button type="submit" size="sm" variant="outline" className="w-full" disabled={assigning}>
                    {assigning ? 'Saving...' : 'Save Assignment'}
                  </Button>
                </form>
              </CardContent>
            </Card>
          ) : null}

          <Card>
            <CardHeader>
              <span className="font-bold text-jd-navy">
                Internal Notes ({order.internalNotes.length})
              </span>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              {canWrite ? (
                <form onSubmit={handleAddNote} className="space-y-2">
                  <Textarea
                    aria-label="Add internal order note"
                    rows={2}
                    value={noteText}
                    onChange={(e) => setNoteText(e.target.value)}
                    placeholder="Private fulfillment note (not visible to buyer)..."
                  />
                  <Button type="submit" size="sm" variant="outline" disabled={savingNote}>
                    {savingNote ? 'Saving...' : 'Add Internal Note'}
                  </Button>
                </form>
              ) : null}
              <div className="space-y-2">
                {order.internalNotes.map((n, i) => (
                  <div key={i} className="rounded border border-slate-200 bg-jd-bg p-2.5">
                    <p className="text-jd-ink/90">{n.note}</p>
                    <p className="mt-1 text-[11px] text-jd-ink/60">
                      {n.authorName} &bull; {formatDateTime(n.createdAt)}
                    </p>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Payment Modal */}
      <Modal
        open={paymentModalOpen}
        onClose={() => setPaymentModalOpen(false)}
        title="Record Order Payment or Invoice"
      >
        <form onSubmit={handleRecordPayment} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField id="pay-type" label="Payment Type" required>
              <Select
                id="pay-type"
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
            <FormField id="pay-inv" label="Invoice #">
              <Input
                id="pay-inv"
                value={payInvoiceNo}
                onChange={(e) => setPayInvoiceNo(e.target.value)}
                placeholder="INV-JDE-2026-01"
              />
            </FormField>
            <FormField id="pay-amt" label={`Expected Amount (${order.currency})`} required>
              <Input
                id="pay-amt"
                type="number"
                step="0.01"
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
              />
            </FormField>
            <FormField id="pay-paid" label={`Paid Amount (${order.currency})`} required>
              <Input
                id="pay-paid"
                type="number"
                step="0.01"
                value={payPaidAmount}
                onChange={(e) => setPayPaidAmount(e.target.value)}
              />
            </FormField>
            <FormField id="pay-method" label="Payment Method">
              <Input
                id="pay-method"
                value={payMethod}
                onChange={(e) => setPayMethod(e.target.value)}
              />
            </FormField>
            <FormField id="pay-ref" label="Bank / SWIFT / LC Reference">
              <Input
                id="pay-ref"
                value={payReference}
                onChange={(e) => setPayReference(e.target.value)}
                placeholder="SWIFT-MT103-9921"
              />
            </FormField>
          </div>
          <label className="flex items-center gap-2 text-xs font-semibold text-jd-navy">
            <input
              id="pay-verified"
              type="checkbox"
              checked={payVerified}
              onChange={(e) => setPayVerified(e.target.checked)}
            />
            <span>Confirm funds / payment receipt verified by authorized finance staff</span>
          </label>
          <FormField id="pay-notes" label="Notes">
            <Textarea
              id="pay-notes"
              rows={2}
              value={payNotes}
              onChange={(e) => setPayNotes(e.target.value)}
            />
          </FormField>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setPaymentModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={savingPayment}>
              {savingPayment ? 'Saving...' : 'Save Payment Entry'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Document Upload Modal */}
      <Modal
        open={docModalOpen}
        onClose={() => setDocModalOpen(false)}
        title="Upload Order Commercial Document"
      >
        <form onSubmit={handleUploadDocument} className="space-y-4">
          <FormField id="odoc-title" label="Document Title" required>
            <Input
              id="odoc-title"
              value={docTitle}
              onChange={(e) => setDocTitle(e.target.value)}
              placeholder="Signed Buyer Purchase Order"
            />
          </FormField>
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField id="odoc-cat" label="Document Category" required>
              <Select
                id="odoc-cat"
                value={docCategory}
                onChange={(e) => setDocCategory(e.target.value as DocumentCategory)}
              >
                {DOCUMENT_CATEGORIES.filter((c) => c !== 'product_image').map((cat) => (
                  <option key={cat} value={cat}>
                    {ORDER_DOC_CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField id="odoc-vis" label="Access Visibility" required>
              <Select
                id="odoc-vis"
                value={docVisibility}
                onChange={(e) => setDocVisibility(e.target.value as DocumentVisibility)}
              >
                <option value="buyer_authorized">Authorized for Buyer Portal</option>
                <option value="admin_only">Internal Admin Only</option>
              </Select>
            </FormField>
          </div>
          <FormField id="odoc-file" label="Select File (PDF / Image / DOCX / XLSX)" required>
            <Input
              id="odoc-file"
              type="file"
              accept=".pdf,.png,.jpg,.jpeg,.webp,.docx,.xlsx"
              onChange={(e) => setDocFile(e.target.files?.[0] ?? null)}
            />
          </FormField>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setDocModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={uploadingDoc || !docFile}>
              {uploadingDoc ? 'Uploading...' : 'Upload Document'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
