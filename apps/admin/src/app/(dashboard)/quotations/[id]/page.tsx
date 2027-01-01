'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  ArrowLeft,
  Bell,
  CheckCircle2,
  ClipboardList,
  Download,
  Eye,
  FilePlus2,
  FileSpreadsheet,
  GitCompare,
  History,
  Lock,
  Printer,
  Send,
} from 'lucide-react';
import { createApiClient, ApiClientError } from '@jd/api-client';
import {
  COMPANY_INFO,
  PERMISSIONS,
  type QuotationDto,
  type QuotationRevisionComparisonDto,
} from '@jd/shared';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  EmptyState,
  LoadingState,
  Modal,
  Select,
  Textarea,
  useToast,
} from '@jd/ui';
import { useAdminAuth } from '@/lib/auth-context';
import { formatDateShort, formatDateTime } from '@/lib/crm-types';
import {
  downloadAuthenticatedPdf,
  formatMoney,
  QUOTATION_STATUS_LABELS,
  QUOTATION_STATUS_TONES,
} from '@/lib/rfq-quotation-types';
import { QuotationFormBuilder } from '@/components/rfq-quotation/QuotationFormBuilder';

export default function QuotationDetailWorkbenchPage() {
  const params = useParams<{ id: string }>();
  const quotationId = String(params.id);
  const { hasPermission } = useAdminAuth();
  const { pushToast } = useToast();

  const canWrite = hasPermission(PERMISSIONS.QUOTATIONS_WRITE);
  const canCreateOrder = hasPermission(PERMISSIONS.ORDERS_WRITE);

  const [quotation, setQuotation] = useState<QuotationDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<'builder' | 'preview' | 'revisions'>('builder');
  const [reviseMode, setReviseMode] = useState(false);

  const [generatingPdf, setGeneratingPdf] = useState(false);
  const [sendingQuote, setSendingQuote] = useState(false);
  const [sendModalOpen, setSendModalOpen] = useState(false);
  const [messageToBuyer, setMessageToBuyer] = useState('');
  const [reminding, setReminding] = useState(false);

  const [fromRev, setFromRev] = useState<number>(1);
  const [toRev, setToRev] = useState<number>(2);
  const [comparison, setComparison] = useState<QuotationRevisionComparisonDto | null>(null);
  const [comparing, setComparing] = useState(false);

  const loadQuotation = useCallback(async () => {
    setLoading(true);
    try {
      const api = createApiClient();
      const data = await api.request<QuotationDto>(`/admin/quotations/${quotationId}`, {
        cache: 'no-store',
      });
      setQuotation(data);
      if (data.revisions.length >= 2) {
        setFromRev(data.revisions[data.revisions.length - 2]!.revisionNumber);
        setToRev(data.revisions[data.revisions.length - 1]!.revisionNumber);
      } else if (data.revisions.length === 1) {
        setFromRev(data.revisions[0]!.revisionNumber);
        setToRev(data.revisions[0]!.revisionNumber);
      }
      if (data.status !== 'draft') {
        setViewMode((prev) => (prev === 'builder' ? 'preview' : prev));
      }
    } catch (err) {
      pushToast({
        title: 'Failed to load quotation',
        message: err instanceof ApiClientError ? err.message : 'Unable to fetch quotation',
        tone: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [pushToast, quotationId]);

  useEffect(() => {
    loadQuotation();
  }, [loadQuotation]);

  async function handleGeneratePdf() {
    setGeneratingPdf(true);
    try {
      const api = createApiClient();
      const res = await api.request<{ filename: string; quotation: QuotationDto }>(
        `/admin/quotations/${quotationId}/generate-pdf`,
        { method: 'POST', body: '{}' },
      );
      setQuotation(res.quotation);
      pushToast({
        title: 'Branded PDF Generated',
        message: `${res.filename} stored privately and ready to download.`,
        tone: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'PDF Generation Failed',
        message: err instanceof ApiClientError ? err.message : 'Unable to generate PDF',
        tone: 'error',
      });
    } finally {
      setGeneratingPdf(false);
    }
  }

  async function handleSendToBuyer() {
    setSendingQuote(true);
    try {
      const api = createApiClient();
      const sent = await api.request<QuotationDto>(`/admin/quotations/${quotationId}/send`, {
        method: 'POST',
        body: JSON.stringify({
          messageToBuyer: messageToBuyer.trim() || undefined,
        }),
      });
      setQuotation(sent);
      setSendModalOpen(false);
      setMessageToBuyer('');
      setReviseMode(false);
      setViewMode('preview');
      pushToast({
        title: 'Quotation Sent to Buyer',
        message: `Revision #${sent.revisionNumber} snapshot locked, PDF attached, and email notification dispatched.`,
        tone: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'Send Failed',
        message: err instanceof ApiClientError ? err.message : 'Unable to send quotation',
        tone: 'error',
      });
    } finally {
      setSendingQuote(false);
    }
  }

  async function handleSendExpiryReminder() {
    setReminding(true);
    try {
      const api = createApiClient();
      const updated = await api.request<QuotationDto>(
        `/admin/quotations/${quotationId}/expiry-reminder`,
        { method: 'POST', body: '{}' },
      );
      setQuotation(updated);
      pushToast({
        title: 'Expiry Reminder Sent',
        message: `Notification sent to ${updated.buyer.primaryEmail}`,
        tone: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'Reminder Failed',
        message: err instanceof ApiClientError ? err.message : 'Unable to send expiry reminder',
        tone: 'error',
      });
    } finally {
      setReminding(false);
    }
  }

  async function handleCompare() {
    setComparing(true);
    try {
      const api = createApiClient();
      const diff = await api.request<QuotationRevisionComparisonDto>(
        `/admin/quotations/${quotationId}/compare?from=${fromRev}&to=${toRev}`,
      );
      setComparison(diff);
    } catch (err) {
      pushToast({
        title: 'Comparison Failed',
        message: err instanceof ApiClientError ? err.message : 'Select valid sent revision numbers',
        tone: 'error',
      });
    } finally {
      setComparing(false);
    }
  }

  if (loading && !quotation) {
    return <LoadingState label="Loading quotation workbench..." />;
  }
  if (!quotation) {
    return (
      <EmptyState title="Quotation not found" description="Requested quotation does not exist." />
    );
  }

  const isEditableDraft = quotation.status === 'draft';
  const canStartRevision =
    canWrite &&
    !isEditableDraft &&
    quotation.status !== 'accepted' &&
    quotation.status !== 'cancelled';

  return (
    <div className="space-y-6">
      {/* Header Toolbar */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <Link
            href="/quotations"
            className="mb-2 inline-flex items-center gap-1.5 text-xs font-semibold text-jd-blue hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Quotations</span>
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-mono text-2xl font-bold text-jd-navy">{quotation.quoteNumber}</h1>
            <Badge tone="gold">Rev #{quotation.revisionNumber}</Badge>
            <Badge tone={QUOTATION_STATUS_TONES[quotation.status]}>
              {QUOTATION_STATUS_LABELS[quotation.status]}
            </Badge>
            <span className="font-mono text-lg font-bold text-jd-blue">
              {formatMoney(quotation.totalAmount, quotation.currency)}
            </span>
          </div>
          <p className="mt-1 text-sm text-jd-ink/75">
            Buyer:{' '}
            <Link href={`/crm/buyers/${quotation.buyer.id}`} className="font-semibold text-jd-blue underline">
              {quotation.buyer.companyName}
            </Link>{' '}
            ({quotation.buyer.country})
            {quotation.rfq ? (
              <>
                {' '}
                &bull; RFQ:{' '}
                <Link href={`/rfqs/${quotation.rfq.id}`} className="font-mono text-jd-blue underline">
                  {quotation.rfq.rfqNumber}
                </Link>
              </>
            ) : null}{' '}
            &bull; Valid Until: <strong>{formatDateShort(quotation.validUntil)}</strong>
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
              <span>{generatingPdf ? 'Generating...' : 'Generate PDF'}</span>
            </Button>
          ) : null}

          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() =>
              downloadAuthenticatedPdf(
                `/admin/quotations/${quotation.id}/pdf`,
                `${quotation.quoteNumber}-Rev${quotation.revisionNumber}.pdf`,
              ).catch((err) =>
                pushToast({
                  title: 'Download failed',
                  message: err instanceof Error ? err.message : 'Unable to download PDF',
                  tone: 'error',
                }),
              )
            }
          >
            <Download className="h-4 w-4" />
            <span>Download PDF</span>
          </Button>

          {canWrite &&
          quotation.status !== 'accepted' &&
          quotation.status !== 'cancelled' &&
          isEditableDraft ? (
            <Button type="button" size="sm" onClick={() => setSendModalOpen(true)}>
              <Send className="h-4 w-4" />
              <span>Send Rev #{quotation.revisionNumber} to Buyer</span>
            </Button>
          ) : null}

          {canStartRevision ? (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => {
                setReviseMode(true);
                setViewMode('builder');
              }}
            >
              <FilePlus2 className="h-4 w-4" />
              <span>Create Revision #{quotation.revisionNumber + 1}</span>
            </Button>
          ) : null}

          {canWrite && (quotation.status === 'sent' || quotation.status === 'revised') ? (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={reminding}
              onClick={handleSendExpiryReminder}
            >
              <Bell className="h-4 w-4" />
              <span>{reminding ? 'Sending...' : 'Expiry Reminder'}</span>
            </Button>
          ) : null}

          {canCreateOrder && quotation.status === 'accepted' ? (
            <Link href={`/orders/new?quotationId=${quotation.id}`}>
              <Button type="button" size="sm">
                <ClipboardList className="h-4 w-4" />
                <span>Convert to Order</span>
              </Button>
            </Link>
          ) : null}
        </div>
      </div>

      {/* Buyer Response Audit Banner */}
      {quotation.responseAction ? (
        <div
          className={`rounded-lg border p-4 text-sm ${
            quotation.responseAction === 'accepted'
              ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
              : quotation.responseAction === 'rejected'
                ? 'border-red-300 bg-red-50 text-red-950'
                : 'border-amber-300 bg-amber-50 text-amber-950'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-2 font-bold">
              <CheckCircle2 className="h-4 w-4" />
              <span>
                Buyer Response: {quotation.responseAction.replace(/_/g, ' ').toUpperCase()}
              </span>
            </span>
            <span className="text-xs">
              By {quotation.respondedByName} ({quotation.respondedByEmail}) &bull;{' '}
              {formatDateTime(quotation.respondedAt)}
            </span>
          </div>
          {quotation.responseNote ? (
            <p className="mt-1.5 text-xs">
              <strong>Note / Reason:</strong> {quotation.responseNote}
            </p>
          ) : null}
        </div>
      ) : null}

      {/* View Switcher Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        <Button
          size="sm"
          variant={viewMode === 'preview' ? 'primary' : 'outline'}
          onClick={() => {
            setReviseMode(false);
            setViewMode('preview');
          }}
        >
          <Eye className="h-4 w-4" />
          <span>Commercial Preview</span>
        </Button>
        <Button
          size="sm"
          variant={viewMode === 'builder' ? 'primary' : 'outline'}
          onClick={() => setViewMode('builder')}
        >
          <FileSpreadsheet className="h-4 w-4" />
          <span>
            {reviseMode
              ? `Create Revision #${quotation.revisionNumber + 1}`
              : isEditableDraft
                ? `Edit Draft (Rev #${quotation.revisionNumber})`
                : `Locked Spec (Rev #${quotation.revisionNumber})`}
          </span>
        </Button>
        <Button
          size="sm"
          variant={viewMode === 'revisions' ? 'primary' : 'outline'}
          onClick={() => setViewMode('revisions')}
        >
          <History className="h-4 w-4" />
          <span>Revision History ({quotation.revisions.length})</span>
        </Button>
      </div>

      {/* Mode 1: Commercial Preview */}
      {viewMode === 'preview' ? (
        <div className="space-y-6">
          <Card surface="dimensional" className="overflow-hidden">
            <div className="border-b border-jd-border bg-gradient-to-br from-white via-jd-ice/80 to-jd-soft/45 p-6 text-jd-deep">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="text-xl font-extrabold tracking-tight text-jd-deep uppercase">
                    {COMPANY_INFO.name}
                  </p>
                  <p className="text-xs font-semibold text-jd-blue">{COMPANY_INFO.fullLocation}</p>
                  <p className="mt-1 text-xs text-jd-muted">
                    {COMPANY_INFO.email} &bull; {COMPANY_INFO.phone}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-xs font-bold tracking-wider text-jd-blue uppercase">
                    Commercial Quotation
                  </p>
                  <p className="font-mono text-lg font-extrabold text-jd-deep">
                    {quotation.quoteNumber} | Rev #{quotation.revisionNumber}
                  </p>
                  <p className="text-xs text-jd-muted">
                    Valid Until: {formatDateShort(quotation.validUntil)}
                  </p>
                </div>
              </div>
            </div>

            <CardContent className="space-y-6 p-6">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-md bg-jd-bg p-4 text-xs">
                  <p className="font-bold text-jd-blue uppercase">Prepared For (Buyer)</p>
                  <p className="mt-1 text-sm font-bold text-jd-navy">
                    {quotation.buyer.companyName}
                  </p>
                  <p>{[quotation.buyer.city, quotation.buyer.country].filter(Boolean).join(', ')}</p>
                  <p>{quotation.buyer.primaryEmail}</p>
                </div>
                <div className="rounded-md bg-jd-bg p-4 text-xs">
                  <p className="font-bold text-jd-blue uppercase">Shipping &amp; Payment</p>
                  <p className="mt-1">
                    <strong>Incoterms:</strong> {quotation.incoterm} &bull;{' '}
                    <strong>Route:</strong> {quotation.portOfLoading} &rarr;{' '}
                    {quotation.destinationPort}
                  </p>
                  <p className="mt-1">
                    <strong>Payment Terms:</strong> {quotation.paymentTerms}
                  </p>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-jd-border bg-jd-ice/85 text-jd-deep uppercase">
                      <th className="px-4 py-3 font-bold">Commodity &amp; Grade / Specs</th>
                      <th className="px-4 py-3 font-bold">Packaging</th>
                      <th className="px-4 py-3 text-right font-bold">Quantity</th>
                      <th className="px-4 py-3 text-right font-bold">Unit Price</th>
                      <th className="px-4 py-3 text-right font-bold">Line Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {quotation.items.map((it, idx) => (
                      <tr key={idx}>
                        <td className="px-3 py-2.5">
                          <p className="font-bold text-jd-navy">
                            {it.productName} — {it.grade}
                          </p>
                          {it.specifications ? (
                            <p className="text-[11px] text-jd-ink/75">{it.specifications}</p>
                          ) : null}
                        </td>
                        <td className="px-3 py-2.5">{it.packaging}</td>
                        <td className="px-3 py-2.5 text-right font-mono">
                          {it.quantity} {it.unit}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono">
                          {formatMoney(it.unitPrice, quotation.currency)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono font-bold text-jd-navy">
                          {formatMoney(it.lineTotal, quotation.currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-col items-end">
                <div className="w-full max-w-sm space-y-1.5 rounded-md border border-slate-200 bg-slate-50 p-4 text-xs">
                  <div className="flex justify-between">
                    <span>Commodity Subtotal</span>
                    <span className="font-mono font-semibold">
                      {formatMoney(quotation.subtotal, quotation.currency)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Packaging Charges</span>
                    <span className="font-mono">
                      {formatMoney(quotation.packagingCharges, quotation.currency)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Freight Charges</span>
                    <span className="font-mono">
                      {formatMoney(quotation.freightCharges, quotation.currency)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Insurance Charges</span>
                    <span className="font-mono">
                      {formatMoney(quotation.insuranceCharges, quotation.currency)}
                    </span>
                  </div>
                  {quotation.otherCharges.map((c, idx) => (
                    <div key={idx} className="flex justify-between">
                      <span>{c.label}</span>
                      <span className="font-mono">{formatMoney(c.amount, quotation.currency)}</span>
                    </div>
                  ))}
                  <div className="flex justify-between border-t border-slate-300 pt-2 text-sm font-bold text-jd-navy">
                    <span>TOTAL OFFER VALUE</span>
                    <span className="font-mono">
                      {formatMoney(quotation.totalAmount, quotation.currency)}
                    </span>
                  </div>
                </div>
              </div>

              {quotation.notes || quotation.termsAndConditions ? (
                <div className="grid gap-4 border-t border-slate-200 pt-4 text-xs sm:grid-cols-2">
                  {quotation.notes ? (
                    <div>
                      <p className="font-bold text-jd-blue uppercase">Commercial Notes</p>
                      <p className="mt-1 whitespace-pre-wrap text-jd-ink">{quotation.notes}</p>
                    </div>
                  ) : null}
                  {quotation.termsAndConditions ? (
                    <div>
                      <p className="font-bold text-jd-blue uppercase">Terms &amp; Conditions</p>
                      <p className="mt-1 whitespace-pre-wrap text-jd-ink">
                        {quotation.termsAndConditions}
                      </p>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <span className="font-bold text-jd-navy">
                Quotation Audit &amp; Activity Log ({quotation.activities.length})
              </span>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              {[...quotation.activities].reverse().map((a) => (
                <div
                  key={a.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-100 px-3 py-2"
                >
                  <div>
                    <p className="font-medium text-jd-navy">{a.summary}</p>
                    <p className="text-jd-ink/65">{a.actorName || a.actorEmail || 'System'}</p>
                  </div>
                  <span className="text-jd-ink/60">{formatDateTime(a.createdAt)}</span>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      ) : viewMode === 'builder' ? (
        <div className="space-y-4">
          {!isEditableDraft && !reviseMode ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950">
              <div className="flex items-center gap-2">
                <Lock className="h-4 w-4 shrink-0 text-amber-700" />
                <span>
                  Sent quotation snapshot <strong>Rev #{quotation.revisionNumber}</strong> is
                  immutable and cannot be silently overwritten.
                </span>
              </div>
              {canStartRevision ? (
                <Button size="sm" variant="secondary" onClick={() => setReviseMode(true)}>
                  Create Revision #{quotation.revisionNumber + 1}
                </Button>
              ) : null}
            </div>
          ) : null}

          <QuotationFormBuilder
            mode={reviseMode ? 'revise' : 'edit'}
            existingQuotation={quotation}
            disabled={!canWrite || (!isEditableDraft && !reviseMode)}
            onSuccess={(updated) => {
              setQuotation(updated);
              setReviseMode(false);
              setViewMode('preview');
            }}
            onCancel={reviseMode ? () => setReviseMode(false) : undefined}
          />
        </div>
      ) : (
        /* Mode 3: Revision History + Side-by-Side Comparison */
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <span className="font-bold text-jd-navy">
                Immutable Revision Snapshots ({quotation.revisions.length})
              </span>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              {quotation.revisions.length === 0 ? (
                <p className="text-jd-ink/65">
                  Send this quotation to lock Revision #1 as an immutable buyer-facing snapshot.
                </p>
              ) : (
                [...quotation.revisions].reverse().map((rev) => (
                  <div
                    key={rev.revisionNumber}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-slate-200 p-3.5"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <Badge tone={rev.revisionNumber === quotation.revisionNumber ? 'gold' : 'neutral'}>
                          Rev #{rev.revisionNumber}
                          {rev.revisionNumber === quotation.revisionNumber ? ' (Current)' : ''}
                        </Badge>
                        <Badge tone={QUOTATION_STATUS_TONES[rev.statusAtSnapshot]}>
                          {QUOTATION_STATUS_LABELS[rev.statusAtSnapshot]}
                        </Badge>
                        <span className="font-mono font-bold text-jd-navy">
                          {formatMoney(rev.totalAmount, rev.currency)}
                        </span>
                      </div>
                      <p className="text-jd-ink/80">
                        Note: {rev.revisionNote || 'No note'} &bull; By {rev.revisedByName} at{' '}
                        {formatDateTime(rev.sentAt ?? rev.revisedAt)}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          {quotation.revisions.length >= 2 ? (
            <Card>
              <CardHeader>
                <span className="flex items-center gap-2 font-bold text-jd-navy">
                  <GitCompare className="h-4 w-4 text-jd-blue" />
                  Compare Quotation Revisions
                </span>
              </CardHeader>
              <CardContent className="space-y-4 text-xs">
                <div className="flex flex-wrap items-end gap-3">
                  <div>
                    <label className="mb-1 block font-semibold text-jd-navy">Base Revision</label>
                    <Select
                      value={String(fromRev)}
                      onChange={(e) => setFromRev(Number(e.target.value))}
                    >
                      {quotation.revisions.map((r) => (
                        <option key={r.revisionNumber} value={r.revisionNumber}>
                          Rev #{r.revisionNumber} ({formatMoney(r.totalAmount, r.currency)})
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-jd-navy">Target Revision</label>
                    <Select
                      value={String(toRev)}
                      onChange={(e) => setToRev(Number(e.target.value))}
                    >
                      {quotation.revisions.map((r) => (
                        <option key={r.revisionNumber} value={r.revisionNumber}>
                          Rev #{r.revisionNumber} ({formatMoney(r.totalAmount, r.currency)})
                        </option>
                      ))}
                    </Select>
                  </div>
                  <Button type="button" size="sm" disabled={comparing} onClick={handleCompare}>
                    {comparing ? 'Comparing...' : 'Compare Revisions'}
                  </Button>
                </div>

                {comparison ? (
                  <div className="space-y-3 border-t border-slate-200 pt-3">
                    <p className="font-bold text-jd-navy">
                      Delta: Rev #{comparison.fromRevisionNumber} &rarr; Rev #
                      {comparison.toRevisionNumber}
                    </p>
                    {comparison.changes.length === 0 ? (
                      <p className="text-jd-ink/70">No commercial summary terms changed.</p>
                    ) : (
                      <div className="space-y-1.5">
                        {comparison.changes.map((c) => (
                          <div
                            key={c.field}
                            className="grid gap-2 rounded bg-slate-50 p-2 sm:grid-cols-3"
                          >
                            <span className="font-semibold text-jd-navy">{c.label}</span>
                            <span className="text-red-700 line-through">{c.before}</span>
                            <span className="font-semibold text-emerald-700">{c.after}</span>
                          </div>
                        ))}
                      </div>
                    )}
                    <div className="space-y-1.5">
                      <p className="font-semibold text-jd-navy">Line Item Changes</p>
                      {comparison.itemChanges.map((ic, i) => (
                        <div key={i} className="rounded border border-slate-200 p-2">
                          <div className="flex items-center justify-between">
                            <strong>
                              {ic.productName} ({ic.grade})
                            </strong>
                            <Badge
                              tone={
                                ic.changeType === 'added'
                                  ? 'success'
                                  : ic.changeType === 'removed'
                                    ? 'danger'
                                    : ic.changeType === 'modified'
                                      ? 'warning'
                                      : 'neutral'
                              }
                            >
                              {ic.changeType.toUpperCase()}
                            </Badge>
                          </div>
                          {ic.beforeSummary ? (
                            <p className="text-jd-ink/70">Before: {ic.beforeSummary}</p>
                          ) : null}
                          {ic.afterSummary ? (
                            <p className="text-jd-navy">After: {ic.afterSummary}</p>
                          ) : null}
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}
              </CardContent>
            </Card>
          ) : null}
        </div>
      )}

      {/* Send to Buyer Confirmation Modal */}
      <Modal
        open={sendModalOpen}
        onClose={() => setSendModalOpen(false)}
        title={`Send ${quotation.quoteNumber} (Rev #${quotation.revisionNumber}) to Buyer`}
        description="Sending locks this revision as an immutable commercial snapshot, generates an authorized PDF, makes it visible in Buyer Portal, and dispatches an email notification."
      >
        <div className="space-y-4">
          <div className="rounded bg-jd-bg p-3 text-xs text-jd-navy">
            Recipient: <strong>{quotation.buyer.companyName}</strong> ({quotation.buyer.primaryEmail})
            &bull; Total: <strong>{formatMoney(quotation.totalAmount, quotation.currency)}</strong>
          </div>
          <Textarea
            rows={3}
            value={messageToBuyer}
            onChange={(e) => setMessageToBuyer(e.target.value)}
            placeholder="Optional covering note included in buyer email..."
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setSendModalOpen(false)}>
              Cancel
            </Button>
            <Button type="button" disabled={sendingQuote} onClick={handleSendToBuyer}>
              <Send className="h-4 w-4" />
              <span>{sendingQuote ? 'Dispatching...' : 'Confirm & Send Quotation'}</span>
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
