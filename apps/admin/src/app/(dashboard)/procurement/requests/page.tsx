'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { ClipboardList, ExternalLink, Plus, Search } from 'lucide-react';
import { ApiClientError, createApiClient } from '@jd/api-client';
import {
  PERMISSIONS,
  PROCUREMENT_REQUEST_STATUSES,
  type OrderDto,
  type ProcurementRequestDto,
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
import {
  PR_STATUS_TONES,
  PROCUREMENT_REQUEST_STATUS_LABELS,
} from '@/lib/procurement-types';

interface PrLineForm {
  productName: string;
  grade: string;
  specifications: string;
  quantity: string;
  unit: string;
  packagingRequirement: string;
}

export default function AdminProcurementRequestsPage() {
  const { hasPermission } = useAdminAuth();
  const { pushToast } = useToast();
  const canWrite = hasPermission(PERMISSIONS.PROCUREMENTS_WRITE);

  const [requests, setRequests] = useState<ProcurementRequestDto[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');

  // Reference options for create PR modal
  const [suppliers, setSuppliers] = useState<SupplierDto[]>([]);
  const [orders, setOrders] = useState<OrderDto[]>([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [orderId, setOrderId] = useState('');
  const [preferredSupplierIds, setPreferredSupplierIds] = useState<string[]>([]);
  const [requiredDate, setRequiredDate] = useState('');
  const [notes, setNotes] = useState('');
  const [submitImmediately, setSubmitImmediately] = useState(true);
  const [items, setItems] = useState<PrLineForm[]>([
    {
      productName: '1121 Steam Basmati Rice',
      grade: 'Grade A Export (99% Purity)',
      specifications: 'Max 12.5% moisture, <1% broken',
      quantity: '25',
      unit: 'MT',
      packagingRequirement: '25 kg PP Woven Export Bags',
    },
  ]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const api = createApiClient();
      const qs = new URLSearchParams({ limit: '50' });
      if (status !== 'all') qs.set('status', status);
      if (search.trim()) qs.set('search', search.trim());
      const res = await api.requestPaginated<ProcurementRequestDto[]>(
        `/admin/procurement/requests?${qs.toString()}`,
        { cache: 'no-store' },
      );
      setRequests(res.data);
      const meta = (res.meta ?? {}) as { total?: number };
      setTotal(meta.total ?? res.data.length);
    } catch (err) {
      pushToast({
        title: 'Failed to load procurement requests',
        message: err instanceof ApiClientError ? err.message : 'Unable to fetch requests',
        tone: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [pushToast, search, status]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!createOpen) return;
    const api = createApiClient();
    api
      .requestPaginated<SupplierDto[]>('/admin/suppliers?limit=100&active=true')
      .then((r) => setSuppliers(r.data))
      .catch(() => {});
    api
      .requestPaginated<OrderDto[]>('/admin/orders?limit=50')
      .then((r) => setOrders(r.data))
      .catch(() => {});
  }, [createOpen]);

  function addLine() {
    setItems((prev) => [
      ...prev,
      {
        productName: 'Non-GMO Yellow Soybean',
        grade: 'Sortex Food Grade',
        specifications: 'Max 11% moisture, 38%+ protein',
        quantity: '22',
        unit: 'MT',
        packagingRequirement: '50 kg PP Woven Bags',
      },
    ]);
  }

  function updateLine(idx: number, key: keyof PrLineForm, val: string) {
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, [key]: val } : it)));
  }

  function toggleSupplier(id: string) {
    setPreferredSupplierIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const api = createApiClient();
      const created = await api.request<ProcurementRequestDto>('/admin/procurement/requests', {
        method: 'POST',
        body: JSON.stringify({
          orderId: orderId || null,
          preferredSupplierIds,
          requiredDate: requiredDate
            ? new Date(`${requiredDate}T00:00:00.000Z`).toISOString()
            : null,
          notes: notes.trim() || undefined,
          submitImmediately,
          items: items.map((it) => ({
            productName: it.productName.trim(),
            grade: it.grade.trim(),
            specifications: it.specifications.trim() || undefined,
            quantity: Number(it.quantity),
            unit: it.unit.trim() || 'MT',
            packagingRequirement: it.packagingRequirement.trim() || undefined,
          })),
        }),
      });
      pushToast({
        title: `Procurement Request ${created.requestNumber} created`,
        tone: 'success',
      });
      setCreateOpen(false);
      setOrderId('');
      setPreferredSupplierIds([]);
      setNotes('');
      await load();
    } catch (err) {
      pushToast({
        title: 'Creation failed',
        message: err instanceof ApiClientError ? err.message : 'Check input values',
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
          <h1 className="text-2xl font-extrabold text-jd-deep">Procurement Requests</h1>
          <p className="mt-1 text-sm text-jd-muted">
            {total} sourcing requisition{total === 1 ? '' : 's'} — request Rice &amp; Soybean lots,
            compare supplier quotations, approve sourcing, and issue POs.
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
              <Plus className="h-4 w-4" /> New Procurement Request
            </Button>
          ) : null}
        </div>
      </div>

      <Card>
        <CardContent className="grid gap-3 pt-6 sm:grid-cols-2">
          <div className="relative">
            <Search className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-jd-muted" />
            <Input
              aria-label="Search procurement requests"
              placeholder="Search PR number, product, grade..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-10"
            />
          </div>
          <Select
            aria-label="Filter PR status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="all">All Statuses</option>
            {PROCUREMENT_REQUEST_STATUSES.map((st) => (
              <option key={st} value={st}>
                {PROCUREMENT_REQUEST_STATUS_LABELS[st]}
              </option>
            ))}
          </Select>
        </CardContent>
      </Card>

      {loading ? (
        <LoadingState label="Loading procurement requests..." />
      ) : requests.length === 0 ? (
        <EmptyState
          icon={<ClipboardList className="h-6 w-6" />}
          title="No procurement requests found"
          description="Create a procurement request to collect supplier quotes for an export order or buffer inventory."
        />
      ) : (
        <Card surface="dimensional">
          <CardContent className="overflow-x-auto p-0">
            <table className="min-w-full divide-y divide-jd-border text-sm">
              <thead className="bg-jd-ice/80 text-left text-[11px] font-bold tracking-wider text-jd-deep uppercase">
                <tr>
                  <th className="px-5 py-3.5">Request ID</th>
                  <th className="px-5 py-3.5">Commodities &amp; Quantities</th>
                  <th className="px-5 py-3.5">Linked Order</th>
                  <th className="px-5 py-3.5">Quotes</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5">Required Date</th>
                  <th className="px-5 py-3.5 text-right">Workbench</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-jd-border/70 bg-white">
                {requests.map((pr) => (
                  <tr key={pr.id} className="hover:bg-jd-ice/35">
                    <td className="px-5 py-3.5">
                      <Link
                        href={`/procurement/requests/${pr.id}`}
                        className="font-mono font-bold text-jd-blue hover:underline"
                      >
                        {pr.requestNumber}
                      </Link>
                      <div className="text-xs text-jd-muted">
                        Created {formatDateShort(pr.createdAt)}
                      </div>
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="font-semibold text-jd-deep">
                        {pr.items.map((it) => `${it.productName} (${it.quantity} ${it.unit})`).join(', ')}
                      </div>
                      <div className="text-xs text-jd-muted">
                        {pr.items.map((it) => it.grade).join(' • ')}
                      </div>
                    </td>
                    <td className="px-5 py-3.5 text-xs font-mono text-jd-deep">
                      {pr.order ? pr.order.orderNumber : 'Stock / General'}
                    </td>
                    <td className="px-5 py-3.5">
                      <Badge tone="ice">{pr.quotationsCount ?? 0} Quote(s)</Badge>
                    </td>
                    <td className="px-5 py-3.5">
                      <Badge tone={PR_STATUS_TONES[pr.status]}>
                        {PROCUREMENT_REQUEST_STATUS_LABELS[pr.status]}
                      </Badge>
                    </td>
                    <td className="px-5 py-3.5 text-xs text-jd-muted">
                      {pr.requiredDate ? formatDateShort(pr.requiredDate) : '—'}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <Link href={`/procurement/requests/${pr.id}`}>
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
        title="Create Procurement Request"
        description="Specify Rice or Soybean tonnage, grade tolerances, and target suppliers."
        className="max-w-3xl"
      >
        <form onSubmit={handleCreate} className="max-h-[75vh] space-y-4 overflow-y-auto pr-1">
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField id="pr-order" label="Link to Customer Order (Optional)">
              <Select
                id="pr-order"
                value={orderId}
                onChange={(e) => setOrderId(e.target.value)}
              >
                <option value="">General Sourcing / Warehouse Stock</option>
                {orders.map((ord) => (
                  <option key={ord.id} value={ord.id}>
                    {ord.orderNumber} — {ord.buyer.companyName}
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField id="pr-date" label="Required Dispatch Date">
              <Input
                id="pr-date"
                type="date"
                value={requiredDate}
                onChange={(e) => setRequiredDate(e.target.value)}
              />
            </FormField>
          </div>

          <div className="space-y-3 rounded-2xl border border-jd-border bg-jd-ice/45 p-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold tracking-wider text-jd-deep uppercase">
                Requested Line Items ({items.length})
              </p>
              <Button type="button" size="sm" variant="outline" onClick={addLine}>
                <Plus className="h-3.5 w-3.5" /> Add Line
              </Button>
            </div>
            {items.map((line, idx) => (
              <div
                key={idx}
                className="grid gap-2.5 rounded-xl border border-jd-border bg-white p-3 sm:grid-cols-3"
              >
                <FormField id={`pr-pn-${idx}`} label="Product Name" required>
                  <Input
                    id={`pr-pn-${idx}`}
                    value={line.productName}
                    onChange={(e) => updateLine(idx, 'productName', e.target.value)}
                    required
                  />
                </FormField>
                <FormField id={`pr-gr-${idx}`} label="Grade" required>
                  <Input
                    id={`pr-gr-${idx}`}
                    value={line.grade}
                    onChange={(e) => updateLine(idx, 'grade', e.target.value)}
                    required
                  />
                </FormField>
                <div className="grid grid-cols-2 gap-2">
                  <FormField id={`pr-qty-${idx}`} label="Qty" required>
                    <Input
                      id={`pr-qty-${idx}`}
                      type="number"
                      step="0.01"
                      value={line.quantity}
                      onChange={(e) => updateLine(idx, 'quantity', e.target.value)}
                      required
                    />
                  </FormField>
                  <FormField id={`pr-unit-${idx}`} label="Unit" required>
                    <Input
                      id={`pr-unit-${idx}`}
                      value={line.unit}
                      onChange={(e) => updateLine(idx, 'unit', e.target.value)}
                      required
                    />
                  </FormField>
                </div>
                <FormField id={`pr-spec-${idx}`} label="Specs">
                  <Input
                    id={`pr-spec-${idx}`}
                    value={line.specifications}
                    onChange={(e) => updateLine(idx, 'specifications', e.target.value)}
                  />
                </FormField>
                <FormField id={`pr-pkg-${idx}`} label="Packaging" className="sm:col-span-2">
                  <Input
                    id={`pr-pkg-${idx}`}
                    value={line.packagingRequirement}
                    onChange={(e) => updateLine(idx, 'packagingRequirement', e.target.value)}
                  />
                </FormField>
              </div>
            ))}
          </div>

          {suppliers.length > 0 ? (
            <div>
              <p className="mb-1.5 text-xs font-bold text-jd-deep uppercase">
                Preferred Suppliers (Optional)
              </p>
              <div className="flex max-h-28 flex-wrap gap-2 overflow-y-auto rounded-xl border border-jd-border p-2.5">
                {suppliers.map((sup) => (
                  <label
                    key={sup.id}
                    className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-jd-border bg-jd-ice/40 px-2.5 py-1 text-xs font-medium text-jd-deep"
                  >
                    <input
                      type="checkbox"
                      checked={preferredSupplierIds.includes(sup.id)}
                      onChange={() => toggleSupplier(sup.id)}
                    />
                    <span>{sup.companyName}</span>
                  </label>
                ))}
              </div>
            </div>
          ) : null}

          <FormField id="pr-notes" label="Notes & Sourcing Instructions">
            <Textarea
              id="pr-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </FormField>

          <label className="flex items-center gap-2 text-xs font-semibold text-jd-deep">
            <input
              type="checkbox"
              checked={submitImmediately}
              onChange={(e) => setSubmitImmediately(e.target.checked)}
            />
            <span>Submit immediately for internal approval &amp; supplier quotation collection</span>
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving...' : 'Create Procurement Request'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
