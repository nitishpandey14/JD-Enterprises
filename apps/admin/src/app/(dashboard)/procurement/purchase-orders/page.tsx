'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { ExternalLink, FileSpreadsheet, Plus, Search } from 'lucide-react';
import { ApiClientError, createApiClient } from '@jd/api-client';
import {
  CURRENCIES,
  PERMISSIONS,
  PURCHASE_ORDER_STATUSES,
  type CurrencyCode,
  type PurchaseOrderDto,
  type SupplierDto,
} from '@jd/shared';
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
import { formatDateShort } from '@/lib/crm-types';
import { PAYMENT_STATUS_LABELS, PAYMENT_STATUS_TONES } from '@/lib/order-types';
import {
  PO_APPROVAL_LABELS,
  PO_APPROVAL_TONES,
  PO_STATUS_TONES,
  PURCHASE_ORDER_STATUS_LABELS,
  SUPPLIER_VERIFIED_LABELS,
} from '@/lib/procurement-types';
import { formatMoney } from '@/lib/rfq-quotation-types';

export default function AdminPurchaseOrdersPage() {
  const { hasPermission } = useAdminAuth();
  const { pushToast } = useToast();
  const canWrite = hasPermission(PERMISSIONS.PROCUREMENTS_WRITE);

  const [pos, setPos] = useState<PurchaseOrderDto[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [currency, setCurrency] = useState('all');

  // Create standalone PO modal
  const [createOpen, setCreateOpen] = useState(false);
  const [suppliers, setSuppliers] = useState<SupplierDto[]>([]);
  const [saving, setSaving] = useState(false);
  const [supplierId, setSupplierId] = useState('');
  const [poCurrency, setPoCurrency] = useState<CurrencyCode>('INR');
  const [productName, setProductName] = useState('1121 Basmati Golden Sella Rice');
  const [grade, setGrade] = useState('Sortex Clean Grade A');
  const [packaging, setPackaging] = useState('50 kg PP Woven Bags');
  const [quantity, setQuantity] = useState('25');
  const [unit, setUnit] = useState('MT');
  const [unitPrice, setUnitPrice] = useState('62000');
  const [deliveryTerms, setDeliveryTerms] = useState('Delivered Bhopal / Mill Gate Inspection');
  const [paymentTerms, setPaymentTerms] = useState('25% Advance, 75% Post QC Inspection');
  const [expectedDate, setExpectedDate] = useState('');
  const [notes, setNotes] = useState('');
  const [submitForApproval, setSubmitForApproval] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const api = createApiClient();
      const qs = new URLSearchParams({ limit: '50' });
      if (status !== 'all') qs.set('status', status);
      if (currency !== 'all') qs.set('currency', currency);
      if (search.trim()) qs.set('search', search.trim());

      const res = await api.requestPaginated<PurchaseOrderDto[]>(
        `/admin/procurement/purchase-orders?${qs.toString()}`,
        { cache: 'no-store' },
      );
      setPos(res.data);
      const meta = (res.meta ?? {}) as { total?: number };
      setTotal(meta.total ?? res.data.length);
    } catch (err) {
      pushToast({
        title: 'Failed to load purchase orders',
        message: err instanceof ApiClientError ? err.message : 'Unable to fetch purchase orders',
        tone: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [currency, pushToast, search, status]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!createOpen) return;
    const api = createApiClient();
    api
      .requestPaginated<SupplierDto[]>('/admin/suppliers?limit=100')
      .then((res) => {
        setSuppliers(res.data);
        if (!supplierId && res.data[0]) setSupplierId(res.data[0].id);
      })
      .catch(() => {});
  }, [createOpen, supplierId]);

  async function handleCreatePo(e: FormEvent) {
    e.preventDefault();
    if (!supplierId) return;
    setSaving(true);
    try {
      const api = createApiClient();
      const created = await api.request<PurchaseOrderDto>('/admin/procurement/purchase-orders', {
        method: 'POST',
        body: JSON.stringify({
          supplierId,
          currency: poCurrency,
          items: [
            {
              productName: productName.trim(),
              grade: grade.trim(),
              packaging: packaging.trim(),
              quantity: Number(quantity),
              unit: unit.trim() || 'MT',
              unitPrice: Number(unitPrice),
            },
          ],
          packagingCharges: 0,
          freightCharges: 0,
          otherCharges: [],
          deliveryTerms: deliveryTerms.trim(),
          paymentTerms: paymentTerms.trim(),
          expectedDeliveryDate: expectedDate
            ? new Date(`${expectedDate}T00:00:00.000Z`).toISOString()
            : null,
          notes: notes.trim() || undefined,
          submitForApproval,
        }),
      });
      pushToast({ title: `Purchase Order ${created.poNumber} created`, tone: 'success' });
      setCreateOpen(false);
      await load();
    } catch (err) {
      pushToast({
        title: 'Purchase order failed',
        message: err instanceof ApiClientError ? err.message : 'Check supplier & fields',
        tone: 'error',
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-jd-border pb-5">
        <div>
          <h1 className="text-2xl font-extrabold text-jd-deep">Purchase Orders</h1>
          <p className="mt-1 text-sm text-jd-muted">
            {total} supplier purchase order{total === 1 ? '' : 's'} — approval governance,
            revisions, branded PO PDFs, GRNs &amp; verified payment reconciliation.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/procurement">
            <Button variant="outline" size="sm">
              Procurement Dashboard
            </Button>
          </Link>
          {canWrite ? (
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" /> Create Purchase Order
            </Button>
          ) : null}
        </div>
      </div>

      <Card>
        <CardContent className="grid gap-3 pt-6 sm:grid-cols-3">
          <div className="relative">
            <Search className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-jd-muted" />
            <Input
              aria-label="Search purchase orders"
              placeholder="Search PO number, supplier..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-10"
            />
          </div>
          <Select
            aria-label="Filter PO status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="all">All PO Statuses</option>
            {PURCHASE_ORDER_STATUSES.map((st) => (
              <option key={st} value={st}>
                {PURCHASE_ORDER_STATUS_LABELS[st]}
              </option>
            ))}
          </Select>
          <Select
            aria-label="Filter PO currency"
            value={currency}
            onChange={(e) => setCurrency(e.target.value)}
          >
            <option value="all">All Currencies</option>
            {CURRENCIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </Select>
        </CardContent>
      </Card>

      {loading ? (
        <LoadingState label="Loading Purchase Orders..." />
      ) : pos.length === 0 ? (
        <EmptyState
          icon={<FileSpreadsheet className="h-6 w-6" />}
          title="No Purchase Orders match your filters"
          description="Create a Purchase Order directly or issue one from an approved Procurement Request quotation."
        />
      ) : (
        <Card surface="dimensional">
          <CardContent className="overflow-x-auto p-0">
            <table className="min-w-full divide-y divide-jd-border text-sm">
              <thead className="bg-jd-ice/80 text-left text-[11px] font-bold tracking-wider text-jd-deep uppercase">
                <tr>
                  <th className="px-5 py-3.5">PO Number</th>
                  <th className="px-5 py-3.5">Supplier</th>
                  <th className="px-5 py-3.5">Total Value</th>
                  <th className="px-5 py-3.5">Approval</th>
                  <th className="px-5 py-3.5">PO Status</th>
                  <th className="px-5 py-3.5">Payment</th>
                  <th className="px-5 py-3.5 text-right">Workbench</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-jd-border/70 bg-white">
                {pos.map((po) => (
                  <tr key={po.id} className="hover:bg-jd-ice/35">
                    <td className="px-5 py-3.5">
                      <Link
                        href={`/procurement/purchase-orders/${po.id}`}
                        className="font-mono font-bold text-jd-blue hover:underline"
                      >
                        {po.poNumber}
                      </Link>
                      <div className="text-xs text-jd-muted">
                        Rev R{po.revisionNumber} &bull; {formatDateShort(po.createdAt)}
                      </div>
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="font-bold text-jd-deep">{po.supplier.companyName}</div>
                      <div className="text-xs text-jd-muted">
                        {po.supplier.location}, {po.supplier.state}
                      </div>
                    </td>
                    <td className="px-5 py-3.5 font-mono font-extrabold text-jd-deep tabular-nums">
                      {formatMoney(po.totalAmount, po.currency)}
                    </td>
                    <td className="px-5 py-3.5">
                      <Badge tone={PO_APPROVAL_TONES[po.approvalStatus]}>
                        {PO_APPROVAL_LABELS[po.approvalStatus]}
                      </Badge>
                    </td>
                    <td className="px-5 py-3.5">
                      <Badge tone={PO_STATUS_TONES[po.status]}>
                        {PURCHASE_ORDER_STATUS_LABELS[po.status]}
                      </Badge>
                    </td>
                    <td className="px-5 py-3.5">
                      <Badge tone={PAYMENT_STATUS_TONES[po.paymentStatus]}>
                        {PAYMENT_STATUS_LABELS[po.paymentStatus]}
                      </Badge>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <Link href={`/procurement/purchase-orders/${po.id}`}>
                        <Button size="sm" variant="outline">
                          Manage <ExternalLink className="h-3.5 w-3.5" />
                        </Button>
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Supplier Purchase Order"
        className="max-w-2xl"
      >
        <form onSubmit={handleCreatePo} className="max-h-[75vh] space-y-4 overflow-y-auto pr-1">
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField id="po-sup" label="Supplier" required>
              <Select
                id="po-sup"
                value={supplierId}
                onChange={(e) => setSupplierId(e.target.value)}
                required
              >
                {suppliers.map((sup) => (
                  <option key={sup.id} value={sup.id}>
                    {sup.companyName} ({SUPPLIER_VERIFIED_LABELS[sup.verifiedStatus]})
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField id="po-curr" label="Currency" required>
              <Select
                id="po-curr"
                value={poCurrency}
                onChange={(e) => setPoCurrency(e.target.value as CurrencyCode)}
              >
                {CURRENCIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Select>
            </FormField>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <FormField id="po-pn" label="Commodity" required>
              <Input
                id="po-pn"
                value={productName}
                onChange={(e) => setProductName(e.target.value)}
                required
              />
            </FormField>
            <FormField id="po-gr" label="Grade" required>
              <Input
                id="po-gr"
                value={grade}
                onChange={(e) => setGrade(e.target.value)}
                required
              />
            </FormField>
          </div>

          <div className="grid gap-3 sm:grid-cols-4">
            <FormField id="po-qty" label="Qty" required>
              <Input
                id="po-qty"
                type="number"
                step="0.01"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                required
              />
            </FormField>
            <FormField id="po-unit" label="Unit" required>
              <Input
                id="po-unit"
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                required
              />
            </FormField>
            <FormField id="po-rate" label={`Unit Price (${poCurrency})`} required>
              <Input
                id="po-rate"
                type="number"
                step="0.01"
                value={unitPrice}
                onChange={(e) => setUnitPrice(e.target.value)}
                required
              />
            </FormField>
            <FormField id="po-pkg" label="Packaging" required>
              <Input
                id="po-pkg"
                value={packaging}
                onChange={(e) => setPackaging(e.target.value)}
                required
              />
            </FormField>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <FormField id="po-del" label="Delivery Terms" required>
              <Input
                id="po-del"
                value={deliveryTerms}
                onChange={(e) => setDeliveryTerms(e.target.value)}
                required
              />
            </FormField>
            <FormField id="po-pay" label="Payment Terms" required>
              <Input
                id="po-pay"
                value={paymentTerms}
                onChange={(e) => setPaymentTerms(e.target.value)}
                required
              />
            </FormField>
          </div>

          <FormField id="po-exp" label="Expected Delivery Date">
            <Input
              id="po-exp"
              type="date"
              value={expectedDate}
              onChange={(e) => setExpectedDate(e.target.value)}
            />
          </FormField>

          <FormField id="po-notes" label="Notes">
            <Textarea
              id="po-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </FormField>

          <label className="flex items-center gap-2 text-xs font-semibold text-jd-deep">
            <input
              type="checkbox"
              checked={submitForApproval}
              onChange={(e) => setSubmitForApproval(e.target.checked)}
            />
            <span>Submit immediately for internal Purchase Order approval</span>
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Creating...' : 'Create Purchase Order'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
