'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  ArrowLeft,
  CheckCircle2,
  FilePlus2,
  Scale,
  ShoppingCart,
  XCircle,
} from 'lucide-react';
import { ApiClientError, createApiClient } from '@jd/api-client';
import {
  CURRENCIES,
  PERMISSIONS,
  type CurrencyCode,
  type ProcurementRequestDto,
  type PurchaseOrderDto,
  type SupplierDto,
  type SupplierQuotationComparisonDto,
  type SupplierQuotationDto,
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
  PR_STATUS_TONES,
  PROCUREMENT_REQUEST_STATUS_LABELS,
  SUPPLIER_QUOTATION_STATUS_LABELS,
  SUPPLIER_QUOTE_STATUS_TONES,
  SUPPLIER_VERIFIED_LABELS,
  SUPPLIER_VERIFIED_TONES,
} from '@/lib/procurement-types';
import { formatMoney } from '@/lib/rfq-quotation-types';

export default function AdminProcurementRequestDetailPage() {
  const params = useParams<{ id: string }>();
  const requestId = String(params.id);
  const router = useRouter();
  const { hasPermission } = useAdminAuth();
  const { pushToast } = useToast();

  const canWrite = hasPermission(PERMISSIONS.PROCUREMENTS_WRITE);
  const canApprove = hasPermission(PERMISSIONS.PROCUREMENTS_APPROVE);

  const [pr, setPr] = useState<ProcurementRequestDto | null>(null);
  const [comparison, setComparison] = useState<SupplierQuotationComparisonDto | null>(null);
  const [suppliers, setSuppliers] = useState<SupplierDto[]>([]);
  const [loading, setLoading] = useState(true);

  const [approveNote, setApproveNote] = useState('');
  const [selectedSupplierId, setSelectedSupplierId] = useState('');
  const [approving, setApproving] = useState(false);

  // Record supplier quotation modal
  const [quoteModalOpen, setQuoteModalOpen] = useState(false);
  const [savingQuote, setSavingQuote] = useState(false);
  const [qSupplierId, setQSupplierId] = useState('');
  const [qCurrency, setQCurrency] = useState<CurrencyCode>('INR');
  const [qPackagingCharges, setQPackagingCharges] = useState('0');
  const [qFreightCharges, setQFreightCharges] = useState('0');
  const [qDeliveryTerms, setQDeliveryTerms] = useState('Ex-Mill / Transport to Bhopal Warehouse');
  const [qPaymentTerms, setQPaymentTerms] = useState('25% Advance on PO, 75% after QC Inspection');
  const [qValidDays, setQValidDays] = useState('14');
  const [qNotes, setQNotes] = useState('');
  const [qUnitPrices, setQUnitPrices] = useState<Record<number, string>>({});

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const api = createApiClient();
      const [prRes, cmpRes, supRes] = await Promise.all([
        api.request<ProcurementRequestDto>(`/admin/procurement/requests/${requestId}`, {
          cache: 'no-store',
        }),
        api.request<SupplierQuotationComparisonDto>(
          `/admin/procurement/quotations/compare?procurementRequestId=${requestId}`,
          { cache: 'no-store' },
        ),
        api.requestPaginated<SupplierDto[]>('/admin/suppliers?limit=100'),
      ]);
      setPr(prRes);
      setComparison(cmpRes);
      setSuppliers(supRes.data);
      if (prRes.selectedSupplier) {
        setSelectedSupplierId(prRes.selectedSupplier.id);
      }
      if (!qSupplierId && supRes.data[0]) {
        setQSupplierId(supRes.data[0].id);
      }
      const priceDefaults: Record<number, string> = {};
      prRes.items.forEach((_, idx) => {
        priceDefaults[idx] = priceDefaults[idx] ?? '52000';
      });
      setQUnitPrices(priceDefaults);
    } catch (err) {
      pushToast({
        title: 'Failed to load procurement request',
        message: err instanceof ApiClientError ? err.message : 'Unable to fetch request',
        tone: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [pushToast, qSupplierId, requestId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleApproval(decision: 'approved' | 'rejected') {
    if (!pr || !canApprove) return;
    setApproving(true);
    try {
      const api = createApiClient();
      const updated = await api.request<ProcurementRequestDto>(
        `/admin/procurement/requests/${pr.id}/approve`,
        {
          method: 'POST',
          body: JSON.stringify({
            decision,
            selectedSupplierId: selectedSupplierId || null,
            note: approveNote.trim() || undefined,
          }),
        },
      );
      setPr(updated);
      setApproveNote('');
      pushToast({
        title: `Procurement request ${decision}`,
        tone: decision === 'approved' ? 'success' : 'warning',
      });
    } catch (err) {
      pushToast({
        title: 'Decision failed',
        message: err instanceof ApiClientError ? err.message : 'Unable to record approval',
        tone: 'error',
      });
    } finally {
      setApproving(false);
    }
  }

  async function handleCreateSupplierQuote(e: FormEvent) {
    e.preventDefault();
    if (!pr || !qSupplierId) return;
    setSavingQuote(true);
    try {
      const api = createApiClient();
      const validUntil = new Date(
        Date.now() + Math.max(1, Number(qValidDays) || 14) * 86_400_000,
      ).toISOString();

      await api.request<SupplierQuotationDto>('/admin/procurement/quotations', {
        method: 'POST',
        body: JSON.stringify({
          procurementRequestId: pr.id,
          supplierId: qSupplierId,
          items: pr.items.map((it, idx) => ({
            productId: it.productId,
            productName: it.productName,
            grade: it.grade,
            specifications: it.specifications,
            packaging: it.packagingRequirement || '50 kg PP Woven Bags',
            quantity: it.quantity,
            unit: it.unit,
            unitPrice: Number(qUnitPrices[idx] ?? 0),
          })),
          packagingCharges: Number(qPackagingCharges) || 0,
          freightCharges: Number(qFreightCharges) || 0,
          otherCharges: [],
          currency: qCurrency,
          deliveryTerms: qDeliveryTerms.trim(),
          paymentTerms: qPaymentTerms.trim(),
          validUntil,
          notes: qNotes.trim() || undefined,
          supportingDocumentIds: [],
          status: 'under_comparison',
        }),
      });
      pushToast({ title: 'Supplier quotation recorded for comparison', tone: 'success' });
      setQuoteModalOpen(false);
      await load();
    } catch (err) {
      pushToast({
        title: 'Failed to record supplier quotation',
        message: err instanceof ApiClientError ? err.message : 'Check rates & fields',
        tone: 'error',
      });
    } finally {
      setSavingQuote(false);
    }
  }

  async function handleGeneratePoFromQuote(quote: SupplierQuotationDto) {
    if (!canWrite) return;
    try {
      const api = createApiClient();
      const po = await api.request<PurchaseOrderDto>(
        `/admin/procurement/purchase-orders/from-quotation/${quote.id}`,
        {
          method: 'POST',
          body: JSON.stringify({
            orderId: pr?.order?.id ?? null,
            submitForApproval: false,
          }),
        },
      );
      pushToast({
        title: `Purchase Order ${po.poNumber} drafted from quote ${quote.quoteNumber}`,
        tone: 'success',
      });
      router.push(`/procurement/purchase-orders/${po.id}`);
    } catch (err) {
      pushToast({
        title: 'Cannot create Purchase Order',
        message: err instanceof ApiClientError ? err.message : 'Approve procurement request first',
        tone: 'error',
      });
    }
  }

  if (loading && !pr) {
    return <LoadingState label="Loading procurement workbench..." />;
  }

  if (!pr) {
    return (
      <EmptyState
        title="Procurement Request not found"
        description="The requested requisition record does not exist."
      />
    );
  }

  const quotes = comparison?.quotations ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-jd-border pb-5">
        <div>
          <Link
            href="/procurement/requests"
            className="mb-2 inline-flex items-center gap-1.5 text-xs font-bold text-jd-blue hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> All Procurement Requests
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-extrabold text-jd-deep">{pr.requestNumber}</h1>
            <Badge tone={PR_STATUS_TONES[pr.status]}>
              {PROCUREMENT_REQUEST_STATUS_LABELS[pr.status]}
            </Badge>
            {pr.order ? <Badge tone="ice">Linked Order: {pr.order.orderNumber}</Badge> : null}
          </div>
          <p className="mt-1 text-sm text-jd-muted">
            Created {formatDateShort(pr.createdAt)}
            {pr.requiredDate ? ` • Required by ${formatDateShort(pr.requiredDate)}` : ''}
          </p>
        </div>

        {canWrite ? (
          <Button size="sm" onClick={() => setQuoteModalOpen(true)}>
            <FilePlus2 className="h-4 w-4" /> Record Supplier Quotation
          </Button>
        ) : null}
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-8">
          <Card surface="dimensional">
            <CardHeader>
              <h2 className="font-extrabold text-jd-deep">Requested Commodities &amp; Tolerances</h2>
            </CardHeader>
            <CardContent className="overflow-x-auto p-0">
              <table className="min-w-full divide-y divide-jd-border text-sm">
                <thead className="bg-jd-ice/80 text-left text-[11px] font-bold tracking-wider text-jd-deep uppercase">
                  <tr>
                    <th className="px-5 py-3">Commodity / Grade</th>
                    <th className="px-5 py-3">Quantity</th>
                    <th className="px-5 py-3">Specifications</th>
                    <th className="px-5 py-3">Packaging</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-jd-border/70 bg-white">
                  {pr.items.map((it, idx) => (
                    <tr key={idx}>
                      <td className="px-5 py-3">
                        <div className="font-bold text-jd-deep">{it.productName}</div>
                        <div className="text-xs text-jd-muted">{it.grade}</div>
                      </td>
                      <td className="px-5 py-3 font-mono font-bold text-jd-deep">
                        {it.quantity} {it.unit}
                      </td>
                      <td className="px-5 py-3 text-xs text-jd-muted">
                        {it.specifications || 'Standard Export Tolerance'}
                      </td>
                      <td className="px-5 py-3 text-xs text-jd-muted">
                        {it.packagingRequirement || '50 kg PP Bags'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>

          {/* Side-by-Side Supplier Quotation Comparison */}
          <Card surface="dimensional">
            <CardHeader className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="flex items-center gap-2 font-extrabold text-jd-deep">
                  <Scale className="h-4 w-4 text-jd-blue" />
                  Supplier Quotation Comparison ({quotes.length})
                </h2>
                <p className="text-xs text-jd-muted">
                  Compare quoted prices, charges, terms, and verification status side-by-side before
                  PO issuance.
                </p>
              </div>
              {comparison?.lowestTotalByCurrency.map((low) => (
                <Badge key={low.currency} tone="success">
                  Best {low.currency}: {low.supplierName} (
                  {formatMoney(low.totalAmount, low.currency)})
                </Badge>
              ))}
            </CardHeader>
            <CardContent>
              {quotes.length === 0 ? (
                <p className="py-4 text-sm text-jd-muted">
                  No supplier quotations recorded yet. Record quotes from shortlisted suppliers to
                  compare rates.
                </p>
              ) : (
                <div className="grid gap-4 md:grid-cols-2">
                  {quotes.map((q) => {
                    const isLowest = comparison?.lowestTotalByCurrency.some(
                      (l) => l.quotationId === q.id,
                    );
                    return (
                      <div
                        key={q.id}
                        className={`rounded-2xl border p-5 transition-all ${
                          isLowest
                            ? 'border-emerald-300 bg-emerald-50/40 shadow-card'
                            : 'border-jd-border bg-white shadow-card'
                        }`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <p className="font-mono text-xs font-bold text-jd-blue">
                              {q.quoteNumber}
                            </p>
                            <h3 className="text-base font-extrabold text-jd-deep">
                              {q.supplier.companyName}
                            </h3>
                            <p className="text-xs text-jd-muted">
                              {q.supplier.location}, {q.supplier.state}
                            </p>
                          </div>
                          <div className="flex flex-col items-end gap-1">
                            <Badge tone={SUPPLIER_QUOTE_STATUS_TONES[q.status]}>
                              {SUPPLIER_QUOTATION_STATUS_LABELS[q.status]}
                            </Badge>
                            <Badge tone={SUPPLIER_VERIFIED_TONES[q.supplier.verifiedStatus]}>
                              {SUPPLIER_VERIFIED_LABELS[q.supplier.verifiedStatus]}
                            </Badge>
                          </div>
                        </div>

                        <div className="mt-4 space-y-1.5 border-y border-jd-border/70 py-3 text-xs">
                          {q.items.map((it, idx) => (
                            <div key={idx} className="flex justify-between gap-2">
                              <span className="truncate text-jd-ink">
                                {it.productName} ({it.quantity} {it.unit})
                              </span>
                              <span className="font-mono font-bold text-jd-deep">
                                {formatMoney(it.unitPrice, q.currency)}/{it.unit}
                              </span>
                            </div>
                          ))}
                          <div className="flex justify-between text-jd-muted">
                            <span>Packing + Freight Charges</span>
                            <span className="font-mono">
                              {formatMoney(q.packagingCharges + q.freightCharges, q.currency)}
                            </span>
                          </div>
                        </div>

                        <div className="mt-3 flex items-baseline justify-between">
                          <span className="text-xs font-bold text-jd-muted uppercase">
                            Total Landed
                          </span>
                          <span className="text-xl font-extrabold text-jd-deep tabular-nums">
                            {formatMoney(q.totalAmount, q.currency)}
                          </span>
                        </div>

                        <div className="mt-2 space-y-1 text-xs text-jd-muted">
                          <p>
                            <strong className="text-jd-deep">Delivery:</strong> {q.deliveryTerms}
                          </p>
                          <p>
                            <strong className="text-jd-deep">Payment:</strong> {q.paymentTerms}
                          </p>
                          <p>
                            <strong className="text-jd-deep">Valid Until:</strong>{' '}
                            {formatDateShort(q.validUntil)}
                          </p>
                        </div>

                        {canWrite && pr.status === 'approved' ? (
                          <div className="mt-4 pt-2">
                            <Button
                              size="sm"
                              className="w-full"
                              onClick={() => handleGeneratePoFromQuote(q)}
                            >
                              <ShoppingCart className="h-3.5 w-3.5" />
                              Issue Purchase Order from Quote
                            </Button>
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <h2 className="font-extrabold text-jd-deep">Request Audit History</h2>
            </CardHeader>
            <CardContent>
              <ul className="space-y-2.5 border-l-2 border-jd-border pl-4 text-sm">
                {[...pr.activities].reverse().map((act) => (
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

        {/* Right column: Internal Approval & Selected Supplier */}
        <div className="space-y-6 lg:col-span-4">
          <Card surface="ice">
            <CardHeader>
              <h2 className="font-extrabold text-jd-deep">Internal Sourcing Approval</h2>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              {pr.approvedAt ? (
                <div className="rounded-xl border border-jd-border bg-white p-3.5 text-xs">
                  <p className="font-bold text-jd-deep">
                    Status: {PROCUREMENT_REQUEST_STATUS_LABELS[pr.status]}
                  </p>
                  <p className="mt-1 text-jd-muted">
                    By {pr.approvedByName ?? 'Approver'} on {formatDateTime(pr.approvedAt)}
                  </p>
                  {pr.approvalNote ? (
                    <p className="mt-1.5 text-jd-ink">{pr.approvalNote}</p>
                  ) : null}
                </div>
              ) : (
                <p className="text-xs text-jd-muted">
                  Approve this procurement request before converting a supplier quotation into a
                  Purchase Order.
                </p>
              )}

              {canApprove && pr.status !== 'po_issued' && pr.status !== 'cancelled' ? (
                <div className="space-y-3 border-t border-jd-border pt-3">
                  <FormField id="pr-sel-sup" label="Selected Supplier">
                    <Select
                      id="pr-sel-sup"
                      value={selectedSupplierId}
                      onChange={(e) => setSelectedSupplierId(e.target.value)}
                    >
                      <option value="">Select recommended supplier...</option>
                      {suppliers.map((sup) => (
                        <option key={sup.id} value={sup.id}>
                          {sup.companyName} ({SUPPLIER_VERIFIED_LABELS[sup.verifiedStatus]})
                        </option>
                      ))}
                    </Select>
                  </FormField>
                  <FormField id="pr-app-note" label="Approval / Commercial Note">
                    <Textarea
                      id="pr-app-note"
                      rows={2}
                      value={approveNote}
                      onChange={(e) => setApproveNote(e.target.value)}
                      placeholder="Verified lowest moisture-compliant quote..."
                    />
                  </FormField>
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      size="sm"
                      disabled={approving}
                      onClick={() => handleApproval('approved')}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      disabled={approving}
                      onClick={() => handleApproval('rejected')}
                    >
                      <XCircle className="h-3.5 w-3.5" /> Reject
                    </Button>
                  </div>
                </div>
              ) : null}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Record Supplier Quotation Modal */}
      <Modal
        open={quoteModalOpen}
        onClose={() => setQuoteModalOpen(false)}
        title="Record Supplier Quotation"
        description={`Capture quoted supplier unit pricing for ${pr.requestNumber}.`}
        className="max-w-2xl"
      >
        <form onSubmit={handleCreateSupplierQuote} className="max-h-[75vh] space-y-4 overflow-y-auto pr-1">
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField id="sq-sup" label="Supplier" required>
              <Select
                id="sq-sup"
                value={qSupplierId}
                onChange={(e) => setQSupplierId(e.target.value)}
                required
              >
                {suppliers.map((sup) => (
                  <option key={sup.id} value={sup.id}>
                    {sup.companyName} ({SUPPLIER_VERIFIED_LABELS[sup.verifiedStatus]})
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField id="sq-curr" label="Currency" required>
              <Select
                id="sq-curr"
                value={qCurrency}
                onChange={(e) => setQCurrency(e.target.value as CurrencyCode)}
              >
                {CURRENCIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Select>
            </FormField>
          </div>

          <div className="space-y-2 rounded-2xl border border-jd-border bg-jd-ice/45 p-4">
            <p className="text-xs font-bold text-jd-deep uppercase">Line Item Rates</p>
            {pr.items.map((it, idx) => (
              <div key={idx} className="grid gap-2 rounded-xl border border-jd-border bg-white p-3 sm:grid-cols-3 sm:items-center">
                <div className="sm:col-span-2">
                  <p className="text-sm font-bold text-jd-deep">{it.productName}</p>
                  <p className="text-xs text-jd-muted">
                    {it.grade} &bull; {it.quantity} {it.unit}
                  </p>
                </div>
                <FormField id={`sq-rate-${idx}`} label={`Unit Price (${qCurrency})`} required>
                  <Input
                    id={`sq-rate-${idx}`}
                    type="number"
                    step="0.01"
                    value={qUnitPrices[idx] ?? '0'}
                    onChange={(e) =>
                      setQUnitPrices((prev) => ({ ...prev, [idx]: e.target.value }))
                    }
                    required
                  />
                </FormField>
              </div>
            ))}
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <FormField id="sq-pkg-chg" label="Packaging Charges">
              <Input
                id="sq-pkg-chg"
                type="number"
                step="0.01"
                value={qPackagingCharges}
                onChange={(e) => setQPackagingCharges(e.target.value)}
              />
            </FormField>
            <FormField id="sq-fr-chg" label="Freight Charges">
              <Input
                id="sq-fr-chg"
                type="number"
                step="0.01"
                value={qFreightCharges}
                onChange={(e) => setQFreightCharges(e.target.value)}
              />
            </FormField>
            <FormField id="sq-val" label="Validity (Days)">
              <Input
                id="sq-val"
                type="number"
                min={1}
                max={180}
                value={qValidDays}
                onChange={(e) => setQValidDays(e.target.value)}
              />
            </FormField>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <FormField id="sq-del" label="Delivery Terms" required>
              <Input
                id="sq-del"
                value={qDeliveryTerms}
                onChange={(e) => setQDeliveryTerms(e.target.value)}
                required
              />
            </FormField>
            <FormField id="sq-pay" label="Payment Terms" required>
              <Input
                id="sq-pay"
                value={qPaymentTerms}
                onChange={(e) => setQPaymentTerms(e.target.value)}
                required
              />
            </FormField>
          </div>

          <FormField id="sq-notes" label="Notes">
            <Textarea
              id="sq-notes"
              rows={2}
              value={qNotes}
              onChange={(e) => setQNotes(e.target.value)}
            />
          </FormField>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setQuoteModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={savingQuote}>
              {savingQuote ? 'Saving Quote...' : 'Save Supplier Quotation'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
