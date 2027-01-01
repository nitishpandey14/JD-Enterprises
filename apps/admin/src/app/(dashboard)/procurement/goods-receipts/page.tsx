'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { ClipboardCheck, ShieldAlert, Warehouse } from 'lucide-react';
import { ApiClientError, createApiClient } from '@jd/api-client';
import { PERMISSIONS, type GoodsReceiptDto } from '@jd/shared';
import {
  Badge,
  Button,
  Card,
  CardContent,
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
import { QC_RESULT_LABELS, QC_RESULT_TONES } from '@/lib/procurement-types';

interface ItemDecisionForm {
  poItemIndex: number;
  productName: string;
  unit: string;
  receivedQuantity: number;
  acceptedQuantity: string;
  rejectedQuantity: string;
  storageLocation: string;
  batchLotRef: string;
}

export default function AdminGoodsReceiptsQcPage() {
  const { hasPermission } = useAdminAuth();
  const { pushToast } = useToast();
  const canInspect =
    hasPermission(PERMISSIONS.PROCUREMENTS_WRITE) ||
    hasPermission(PERMISSIONS.INVENTORY_WRITE);

  const [grns, setGrns] = useState<GoodsReceiptDto[]>([]);
  const [loading, setLoading] = useState(true);

  const [inspectTarget, setInspectTarget] = useState<GoodsReceiptDto | null>(null);
  const [overallResult, setOverallResult] = useState<'pass' | 'conditional' | 'fail'>('pass');
  const [gradeChecked, setGradeChecked] = useState('');
  const [moisturePercent, setMoisturePercent] = useState('12.2');
  const [brokenPercent, setBrokenPercent] = useState('0.8');
  const [foreignPercent, setForeignPercent] = useState('0.1');
  const [packagingCondition, setPackagingCondition] = useState('Dry, clean sealed bags');
  const [qcNotes, setQcNotes] = useState('');
  const [itemDecisions, setItemDecisions] = useState<ItemDecisionForm[]>([]);
  const [submittingQc, setSubmittingQc] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const api = createApiClient();
      const res = await api.request<GoodsReceiptDto[]>('/admin/procurement/goods-receipts', {
        cache: 'no-store',
      });
      setGrns(res);
    } catch (err) {
      pushToast({
        title: 'Failed to load Goods Receipts',
        message: err instanceof ApiClientError ? err.message : 'Unable to fetch GRNs',
        tone: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [pushToast]);

  useEffect(() => {
    void load();
  }, [load]);

  function openQcModal(grn: GoodsReceiptDto) {
    setInspectTarget(grn);
    setOverallResult('pass');
    setGradeChecked(grn.items[0]?.grade ?? '');
    setMoisturePercent('12.0');
    setBrokenPercent('0.9');
    setForeignPercent('0.1');
    setPackagingCondition('Clean export-grade bags intact');
    setQcNotes('');
    setItemDecisions(
      grn.items.map((it) => ({
        poItemIndex: it.poItemIndex,
        productName: it.productName,
        unit: it.unit,
        receivedQuantity: it.receivedQuantity,
        acceptedQuantity: String(it.receivedQuantity),
        rejectedQuantity: '0',
        storageLocation: it.storageLocation || 'Bhopal Main Warehouse',
        batchLotRef: it.batchLotRef || `${grn.grnNumber}-L${it.poItemIndex + 1}`,
      })),
    );
  }

  function updateItemDecision(idx: number, key: keyof ItemDecisionForm, val: string) {
    setItemDecisions((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, [key]: val } : row)),
    );
  }

  async function handleInspectSubmit(e: FormEvent) {
    e.preventDefault();
    if (!inspectTarget) return;
    setSubmittingQc(true);
    try {
      const api = createApiClient();
      const result = await api.request<{ grn: GoodsReceiptDto; inventoryCreatedCount: number }>(
        `/admin/procurement/goods-receipts/${inspectTarget.id}/inspect`,
        {
          method: 'POST',
          body: JSON.stringify({
            overallResult,
            productGradeChecked: gradeChecked.trim() || undefined,
            moisturePercent: moisturePercent !== '' ? Number(moisturePercent) : null,
            brokenGrainPercent: brokenPercent !== '' ? Number(brokenPercent) : null,
            foreignMatterPercent: foreignPercent !== '' ? Number(foreignPercent) : null,
            packagingCondition: packagingCondition.trim() || undefined,
            customSpecs: [],
            itemDecisions: itemDecisions.map((d) => ({
              poItemIndex: d.poItemIndex,
              acceptedQuantity: overallResult === 'fail' ? 0 : Number(d.acceptedQuantity),
              rejectedQuantity:
                overallResult === 'fail' ? d.receivedQuantity : Number(d.rejectedQuantity),
              storageLocation: d.storageLocation.trim() || 'Bhopal Main Warehouse',
              batchLotRef: d.batchLotRef.trim() || `${inspectTarget.grnNumber}-LOT`,
            })),
            notes: qcNotes.trim() || undefined,
          }),
        },
      );
      pushToast({
        title: `QC Complete: ${QC_RESULT_LABELS[result.grn.qualityInspection.overallResult]}`,
        message:
          result.inventoryCreatedCount > 0
            ? `Created ${result.inventoryCreatedCount} verified inventory lot(s) for accepted quantities.`
            : 'No inventory increased (0 accepted / failed lot).',
        tone: overallResult === 'fail' ? 'warning' : 'success',
      });
      setInspectTarget(null);
      await load();
    } catch (err) {
      pushToast({
        title: 'QC Inspection Failed',
        message: err instanceof ApiClientError ? err.message : 'Check accepted/rejected sums',
        tone: 'error',
      });
    } finally {
      setSubmittingQc(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-jd-border pb-5">
        <div>
          <h1 className="text-2xl font-extrabold text-jd-deep">
            Goods Receiving &amp; Quality Control
          </h1>
          <p className="mt-1 text-sm text-jd-muted">
            Inspect incoming Rice &amp; Soybean shipments for moisture, broken grain, and foreign
            matter. Inventory increases strictly for QC-accepted quantities.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/procurement/purchase-orders">
            <Button variant="outline" size="sm">
              Purchase Orders
            </Button>
          </Link>
          <Link href="/procurement/inventory">
            <Button size="sm">
              <Warehouse className="h-4 w-4" /> View Inventory Ledger
            </Button>
          </Link>
        </div>
      </div>

      {loading ? (
        <LoadingState label="Loading Goods Receipts & QC queue..." />
      ) : grns.length === 0 ? (
        <EmptyState
          icon={<ClipboardCheck className="h-6 w-6" />}
          title="No Goods Receipts recorded yet"
          description="Open an issued Purchase Order to log received quantities upon warehouse arrival."
        />
      ) : (
        <Card surface="dimensional">
          <CardContent className="overflow-x-auto p-0">
            <table className="min-w-full divide-y divide-jd-border text-sm">
              <thead className="bg-jd-ice/80 text-left text-[11px] font-bold tracking-wider text-jd-deep uppercase">
                <tr>
                  <th className="px-5 py-3.5">GRN &amp; PO</th>
                  <th className="px-5 py-3.5">Supplier</th>
                  <th className="px-5 py-3.5">Quantities (Ord / Rec / Acc / Rej)</th>
                  <th className="px-5 py-3.5">QC Result</th>
                  <th className="px-5 py-3.5">Inventory Posted</th>
                  <th className="px-5 py-3.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-jd-border/70 bg-white">
                {grns.map((grn) => (
                  <tr key={grn.id} className="hover:bg-jd-ice/35">
                    <td className="px-5 py-3.5">
                      <span className="font-mono font-bold text-jd-deep">{grn.grnNumber}</span>
                      <div className="text-xs text-jd-muted">
                        PO:{' '}
                        <Link
                          href={`/procurement/purchase-orders/${grn.purchaseOrder.id}`}
                          className="font-semibold text-jd-blue hover:underline"
                        >
                          {grn.purchaseOrder.poNumber}
                        </Link>{' '}
                        &bull; {formatDateShort(grn.receivedDate)}
                      </div>
                    </td>
                    <td className="px-5 py-3.5 font-semibold text-jd-deep">
                      {grn.supplier.companyName}
                    </td>
                    <td className="px-5 py-3.5 text-xs">
                      {grn.items.map((it, idx) => (
                        <div key={idx} className="mb-1">
                          <span className="font-bold text-jd-deep">{it.productName}:</span>{' '}
                          <span className="font-mono text-jd-muted">
                            {it.orderedQuantity} / {it.receivedQuantity} /{' '}
                            <strong className="text-emerald-700">{it.acceptedQuantity}</strong> /{' '}
                            <strong className="text-red-700">{it.rejectedQuantity}</strong> {it.unit}
                          </span>
                          {(it.shortageQuantity > 0 || it.excessQuantity > 0) ? (
                            <span className="ml-1.5 text-[11px] font-semibold text-amber-800">
                              {it.shortageQuantity > 0
                                ? `(Shortage: ${it.shortageQuantity})`
                                : `(Excess: ${it.excessQuantity})`}
                            </span>
                          ) : null}
                        </div>
                      ))}
                    </td>
                    <td className="px-5 py-3.5">
                      <Badge tone={QC_RESULT_TONES[grn.qualityInspection.overallResult]}>
                        {QC_RESULT_LABELS[grn.qualityInspection.overallResult]}
                      </Badge>
                      {grn.qualityInspection.inspectedAt ? (
                        <div className="mt-1 text-[11px] text-jd-muted">
                          {grn.qualityInspection.inspectorName} &bull;{' '}
                          {formatDateTime(grn.qualityInspection.inspectedAt)}
                        </div>
                      ) : null}
                    </td>
                    <td className="px-5 py-3.5">
                      <Badge tone={grn.inventoryPosted ? 'success' : 'neutral'}>
                        {grn.inventoryPosted ? 'Posted to Stock' : 'Held / Not Posted'}
                      </Badge>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      {!grn.inspectionCompleted && canInspect ? (
                        <Button size="sm" onClick={() => openQcModal(grn)}>
                          Inspect &amp; Record QC
                        </Button>
                      ) : (
                        <span className="text-xs font-semibold text-jd-muted">Finalized</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      <Modal
        open={inspectTarget !== null}
        onClose={() => setInspectTarget(null)}
        title={`Quality Control Inspection — ${inspectTarget?.grnNumber ?? ''}`}
        description="Record real laboratory and physical checks. Only accepted quantities post to warehouse stock."
        className="max-w-2xl"
      >
        <form onSubmit={handleInspectSubmit} className="max-h-[75vh] space-y-4 overflow-y-auto pr-1">
          <div className="rounded-xl border border-jd-border bg-jd-ice/70 p-3 text-xs text-jd-deep">
            <ShieldAlert className="mr-1.5 inline h-4 w-4 text-jd-blue" />
            Selecting <strong>Failed / Rejected</strong> automatically rejects 100% of received
            units and creates <strong>zero</strong> inventory records.
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <FormField id="qc-res" label="Overall QC Verdict" required>
              <Select
                id="qc-res"
                value={overallResult}
                onChange={(e) =>
                  setOverallResult(e.target.value as 'pass' | 'conditional' | 'fail')
                }
              >
                <option value="pass">Pass (Accept Clean Stock)</option>
                <option value="conditional">Conditional Acceptance (Partial / Tolerated)</option>
                <option value="fail">Fail / Reject Entire Shipment</option>
              </Select>
            </FormField>
            <FormField id="qc-grade" label="Verified Grade">
              <Input
                id="qc-grade"
                value={gradeChecked}
                onChange={(e) => setGradeChecked(e.target.value)}
              />
            </FormField>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <FormField id="qc-moist" label="Moisture (%)">
              <Input
                id="qc-moist"
                type="number"
                step="0.01"
                value={moisturePercent}
                onChange={(e) => setMoisturePercent(e.target.value)}
              />
            </FormField>
            <FormField id="qc-broken" label="Broken Grain (%)">
              <Input
                id="qc-broken"
                type="number"
                step="0.01"
                value={brokenPercent}
                onChange={(e) => setBrokenPercent(e.target.value)}
              />
            </FormField>
            <FormField id="qc-fm" label="Foreign Matter (%)">
              <Input
                id="qc-fm"
                type="number"
                step="0.01"
                value={foreignPercent}
                onChange={(e) => setForeignPercent(e.target.value)}
              />
            </FormField>
          </div>

          <FormField id="qc-pkg" label="Packaging Condition">
            <Input
              id="qc-pkg"
              value={packagingCondition}
              onChange={(e) => setPackagingCondition(e.target.value)}
            />
          </FormField>

          <div className="space-y-2 rounded-2xl border border-jd-border bg-jd-ice/45 p-4">
            <p className="text-xs font-bold text-jd-deep uppercase">
              Lot Acceptance Breakdown
            </p>
            {itemDecisions.map((item, idx) => (
              <div
                key={item.poItemIndex}
                className="grid gap-2.5 rounded-xl border border-jd-border bg-white p-3 sm:grid-cols-4"
              >
                <div className="sm:col-span-4">
                  <p className="text-sm font-bold text-jd-deep">
                    {item.productName} — Received {item.receivedQuantity} {item.unit}
                  </p>
                </div>
                <FormField id={`qc-acc-${idx}`} label="Accepted Qty" required>
                  <Input
                    id={`qc-acc-${idx}`}
                    type="number"
                    step="0.01"
                    disabled={overallResult === 'fail'}
                    value={overallResult === 'fail' ? '0' : item.acceptedQuantity}
                    onChange={(e) => updateItemDecision(idx, 'acceptedQuantity', e.target.value)}
                  />
                </FormField>
                <FormField id={`qc-rej-${idx}`} label="Rejected Qty" required>
                  <Input
                    id={`qc-rej-${idx}`}
                    type="number"
                    step="0.01"
                    disabled={overallResult === 'fail'}
                    value={
                      overallResult === 'fail'
                        ? String(item.receivedQuantity)
                        : item.rejectedQuantity
                    }
                    onChange={(e) => updateItemDecision(idx, 'rejectedQuantity', e.target.value)}
                  />
                </FormField>
                <FormField id={`qc-loc-${idx}`} label="Storage Bay" required>
                  <Input
                    id={`qc-loc-${idx}`}
                    value={item.storageLocation}
                    onChange={(e) => updateItemDecision(idx, 'storageLocation', e.target.value)}
                  />
                </FormField>
                <FormField id={`qc-lot-${idx}`} label="Batch / Lot Ref" required>
                  <Input
                    id={`qc-lot-${idx}`}
                    value={item.batchLotRef}
                    onChange={(e) => updateItemDecision(idx, 'batchLotRef', e.target.value)}
                  />
                </FormField>
              </div>
            ))}
          </div>

          <FormField id="qc-notes" label="Inspector Notes">
            <Textarea
              id="qc-notes"
              rows={2}
              value={qcNotes}
              onChange={(e) => setQcNotes(e.target.value)}
            />
          </FormField>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setInspectTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" disabled={submittingQc}>
              {submittingQc ? 'Posting Inspection...' : 'Finalize QC Inspection'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
