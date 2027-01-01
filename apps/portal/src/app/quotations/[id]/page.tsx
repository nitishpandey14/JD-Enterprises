'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  GitCompare,
  HelpCircle,
  History,
  XCircle,
} from 'lucide-react';
import { createApiClient, ApiClientError } from '@jd/api-client';
import {
  COMPANY_INFO,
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
import { PortalShell } from '@/components/PortalShell';
import {
  downloadPortalFile,
  formatDateShort,
  formatDateTime,
  formatMoney,
  QUOTATION_STATUS_LABELS,
  QUOTATION_STATUS_TONES,
} from '@/lib/portal-types';

function PortalQuotationDetailContent() {
  const params = useParams<{ id: string }>();
  const quotationId = String(params.id);
  const { pushToast } = useToast();

  const [quotation, setQuotation] = useState<QuotationDto | null>(null);
  const [loading, setLoading] = useState(true);

  const [actionModal, setActionModal] = useState<
    null | 'accepted' | 'rejected' | 'clarification_requested'
  >(null);
  const [noteInput, setNoteInput] = useState('');
  const [submittingAction, setSubmittingAction] = useState(false);

  const [fromRev, setFromRev] = useState(1);
  const [toRev, setToRev] = useState(2);
  const [comparison, setComparison] = useState<QuotationRevisionComparisonDto | null>(null);

  const loadQuotation = useCallback(async () => {
    setLoading(true);
    try {
      const api = createApiClient();
      const data = await api.request<QuotationDto>(`/portal/quotations/${quotationId}`, {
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
    } catch (err) {
      pushToast({
        title: 'Quotation unavailable',
        message: err instanceof ApiClientError ? err.message : 'Unable to load quotation',
        tone: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [pushToast, quotationId]);

  useEffect(() => {
    loadQuotation();
  }, [loadQuotation]);

  async function handleSubmitResponse() {
    if (!actionModal) return;
    setSubmittingAction(true);
    try {
      const api = createApiClient();
      const updated = await api.request<QuotationDto>(
        `/portal/quotations/${quotationId}/respond`,
        {
          method: 'POST',
          body: JSON.stringify({
            action: actionModal,
            note: noteInput.trim() || undefined,
          }),
        },
      );
      setQuotation(updated);
      setActionModal(null);
      setNoteInput('');
      pushToast({
        title:
          actionModal === 'accepted'
            ? 'Quotation Accepted'
            : actionModal === 'rejected'
              ? 'Quotation Rejected'
              : 'Clarification Request Sent',
        message: `Response recorded for ${updated.quoteNumber}.`,
        tone: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'Action Failed',
        message: err instanceof ApiClientError ? err.message : 'Unable to submit response',
        tone: 'error',
      });
    } finally {
      setSubmittingAction(false);
    }
  }

  async function handleCompare() {
    try {
      const api = createApiClient();
      const diff = await api.request<QuotationRevisionComparisonDto>(
        `/portal/quotations/${quotationId}/compare?from=${fromRev}&to=${toRev}`,
      );
      setComparison(diff);
    } catch (err) {
      pushToast({
        title: 'Compare failed',
        message: err instanceof ApiClientError ? err.message : 'Unable to compare revisions',
        tone: 'error',
      });
    }
  }

  if (loading) return <LoadingState label="Loading commercial quotation..." />;
  if (!quotation) {
    return (
      <EmptyState
        title="Quotation not accessible"
        description="This quotation does not exist or belongs to another buyer account."
      />
    );
  }

  const canRespond =
    quotation.status !== 'draft' &&
    quotation.status !== 'accepted' &&
    quotation.status !== 'cancelled';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <Link
            href="/quotations"
            className="mb-2 inline-flex items-center gap-1.5 text-xs font-semibold text-jd-blue hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to My Quotations</span>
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
            {quotation.incoterm} &bull; {quotation.portOfLoading} &rarr; {quotation.destinationPort}{' '}
            &bull; Valid Until: <strong>{formatDateShort(quotation.validUntil)}</strong>
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() =>
              downloadPortalFile(
                `/portal/quotations/${quotation.id}/pdf`,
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
            <span>Download Official PDF</span>
          </Button>

          {canRespond ? (
            <>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  setNoteInput('');
                  setActionModal('clarification_requested');
                }}
              >
                <HelpCircle className="h-4 w-4" />
                <span>Request Clarification</span>
              </Button>
              <Button
                type="button"
                size="sm"
                variant="danger"
                onClick={() => {
                  setNoteInput('');
                  setActionModal('rejected');
                }}
              >
                <XCircle className="h-4 w-4" />
                <span>Reject Offer</span>
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setNoteInput('');
                  setActionModal('accepted');
                }}
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>Accept Quotation</span>
              </Button>
            </>
          ) : null}
        </div>
      </div>

      {/* Response Confirmation Banner */}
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
          <p className="font-bold">
            Recorded Response: {quotation.responseAction.replace(/_/g, ' ').toUpperCase()} —{' '}
            {formatDateTime(quotation.respondedAt)}
          </p>
          <p className="mt-1 text-xs">
            Confirmed by: {quotation.respondedByName} ({quotation.respondedByEmail})
          </p>
          {quotation.responseNote ? (
            <p className="mt-1 text-xs">Message: {quotation.responseNote}</p>
          ) : null}
          {quotation.status === 'accepted' ? (
            <Link
              href="/orders"
              className="mt-2 inline-block text-xs font-bold text-jd-blue underline"
            >
              Track Converted Export Order in My Orders &rarr;
            </Link>
          ) : null}
        </div>
      ) : null}

      {/* Commercial Specification Card */}
      <Card>
        <CardHeader>
          <span className="font-bold text-jd-navy">
            Commercial Offer Details ({COMPANY_INFO.name})
          </span>
        </CardHeader>
        <CardContent className="space-y-6">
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

          <div className="grid gap-6 md:grid-cols-2">
            <div className="space-y-2 text-xs">
              <p>
                <strong className="text-jd-navy">Payment Terms:</strong> {quotation.paymentTerms}
              </p>
              {quotation.notes ? (
                <p>
                  <strong className="text-jd-navy">Notes:</strong> {quotation.notes}
                </p>
              ) : null}
              {quotation.termsAndConditions ? (
                <div>
                  <strong className="text-jd-navy">Terms &amp; Conditions:</strong>
                  <p className="mt-1 whitespace-pre-wrap text-jd-ink/80">
                    {quotation.termsAndConditions}
                  </p>
                </div>
              ) : null}
            </div>

            <div className="space-y-1.5 rounded-md border border-slate-200 bg-slate-50 p-4 text-xs">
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
        </CardContent>
      </Card>

      {/* Revision History & Comparison */}
      <Card>
        <CardHeader className="flex items-center justify-between">
          <span className="flex items-center gap-2 font-bold text-jd-navy">
            <History className="h-4 w-4 text-jd-blue" />
            Quotation Revision History ({quotation.revisions.length})
          </span>
        </CardHeader>
        <CardContent className="space-y-4 text-xs">
          {quotation.revisions.map((r) => (
            <div
              key={r.revisionNumber}
              className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-200 px-3 py-2"
            >
              <div>
                <Badge tone={r.revisionNumber === quotation.revisionNumber ? 'gold' : 'neutral'}>
                  Rev #{r.revisionNumber}
                </Badge>
                <span className="ml-2 font-mono font-bold text-jd-navy">
                  {formatMoney(r.totalAmount, r.currency)}
                </span>
                {r.revisionNote ? (
                  <span className="ml-2 text-jd-ink/75">— {r.revisionNote}</span>
                ) : null}
              </div>
              <span className="text-jd-ink/60">{formatDateTime(r.sentAt ?? r.revisedAt)}</span>
            </div>
          ))}

          {quotation.revisions.length >= 2 ? (
            <div className="space-y-3 border-t border-slate-200 pt-3">
              <div className="flex flex-wrap items-end gap-3">
                <Select value={String(fromRev)} onChange={(e) => setFromRev(Number(e.target.value))}>
                  {quotation.revisions.map((r) => (
                    <option key={r.revisionNumber} value={r.revisionNumber}>
                      From Rev #{r.revisionNumber}
                    </option>
                  ))}
                </Select>
                <Select value={String(toRev)} onChange={(e) => setToRev(Number(e.target.value))}>
                  {quotation.revisions.map((r) => (
                    <option key={r.revisionNumber} value={r.revisionNumber}>
                      To Rev #{r.revisionNumber}
                    </option>
                  ))}
                </Select>
                <Button size="sm" variant="outline" onClick={handleCompare}>
                  <GitCompare className="h-3.5 w-3.5" />
                  <span>Compare Revisions</span>
                </Button>
              </div>
              {comparison ? (
                <div className="space-y-1.5 rounded bg-slate-50 p-3">
                  {comparison.changes.map((c) => (
                    <div key={c.field} className="grid gap-2 sm:grid-cols-3">
                      <span className="font-semibold">{c.label}</span>
                      <span className="text-red-700 line-through">{c.before}</span>
                      <span className="font-semibold text-emerald-700">{c.after}</span>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}
        </CardContent>
      </Card>

      {/* Response Modal */}
      <Modal
        open={actionModal !== null}
        onClose={() => setActionModal(null)}
        title={
          actionModal === 'accepted'
            ? `Accept Quotation ${quotation.quoteNumber} (Rev #${quotation.revisionNumber})`
            : actionModal === 'rejected'
              ? `Reject Quotation ${quotation.quoteNumber}`
              : `Request Clarification on ${quotation.quoteNumber}`
        }
        description={
          actionModal === 'accepted'
            ? `Confirming records your authenticated buyer identity and timestamp cleanly.`
            : undefined
        }
      >
        <div className="space-y-4">
          {actionModal === 'accepted' ? (
            <div className="rounded bg-emerald-50 p-3 text-xs text-emerald-900">
              Total Confirmed Value:{' '}
              <strong>{formatMoney(quotation.totalAmount, quotation.currency)}</strong> (
              {quotation.incoterm}, {quotation.destinationPort})
            </div>
          ) : null}

          <Textarea
            rows={3}
            required={actionModal !== 'accepted'}
            value={noteInput}
            onChange={(e) => setNoteInput(e.target.value)}
            placeholder={
              actionModal === 'accepted'
                ? 'Optional acceptance remarks or preferred vessel target...'
                : actionModal === 'rejected'
                  ? 'Please state the reason for rejecting this offer (required)...'
                  : 'Enter your clarification question regarding price, specs, or payment...'
            }
          />

          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setActionModal(null)}>
              Cancel
            </Button>
            <Button
              variant={actionModal === 'rejected' ? 'danger' : 'primary'}
              disabled={
                submittingAction ||
                (actionModal !== 'accepted' && noteInput.trim().length < 5)
              }
              onClick={handleSubmitResponse}
            >
              {submittingAction
                ? 'Recording Response...'
                : actionModal === 'accepted'
                  ? 'Confirm Acceptance'
                  : actionModal === 'rejected'
                    ? 'Confirm Rejection'
                    : 'Send Clarification Request'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

export default function PortalQuotationDetailPage() {
  return (
    <PortalShell>
      <PortalQuotationDetailContent />
    </PortalShell>
  );
}
