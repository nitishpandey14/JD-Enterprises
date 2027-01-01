'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Search, Warehouse } from 'lucide-react';
import { ApiClientError, createApiClient } from '@jd/api-client';
import type { InventoryItemDto } from '@jd/shared';
import {
  Badge,
  Button,
  Card,
  CardContent,
  EmptyState,
  Input,
  LoadingState,
  Select,
  useToast,
} from '@jd/ui';
import { formatDateShort } from '@/lib/crm-types';
import { QC_RESULT_LABELS, QC_RESULT_TONES } from '@/lib/procurement-types';

export default function AdminInventoryLedgerPage() {
  const { pushToast } = useToast();
  const [items, setItems] = useState<InventoryItemDto[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [qcStatus, setQcStatus] = useState('all');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const api = createApiClient();
      const qs = new URLSearchParams({ limit: '50' });
      if (category !== 'all') qs.set('category', category);
      if (qcStatus !== 'all') qs.set('qcStatus', qcStatus);
      if (search.trim()) qs.set('search', search.trim());

      const res = await api.requestPaginated<InventoryItemDto[]>(
        `/admin/procurement/inventory?${qs.toString()}`,
        { cache: 'no-store' },
      );
      setItems(res.data);
      const meta = (res.meta ?? {}) as { total?: number };
      setTotal(meta.total ?? res.data.length);
    } catch (err) {
      pushToast({
        title: 'Failed to load warehouse inventory',
        message: err instanceof ApiClientError ? err.message : 'Unable to fetch inventory',
        tone: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [category, pushToast, qcStatus, search]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-jd-border pb-5">
        <div>
          <h1 className="text-2xl font-extrabold text-jd-deep">
            Warehouse Inventory Ledger
          </h1>
          <p className="mt-1 text-sm text-jd-muted">
            {total} QC-approved stock lot{total === 1 ? '' : 's'}. Stock entries trace directly to
            inspected Goods Receipts and verified Purchase Orders.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/procurement/goods-receipts">
            <Button variant="outline" size="sm">
              Goods Receipts &amp; QC
            </Button>
          </Link>
          <Link href="/procurement">
            <Button size="sm">Procurement Dashboard</Button>
          </Link>
        </div>
      </div>

      <Card>
        <CardContent className="grid gap-3 pt-6 sm:grid-cols-3">
          <div className="relative">
            <Search className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-jd-muted" />
            <Input
              aria-label="Search inventory lots"
              placeholder="Search lot code, batch ref, commodity..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-10"
            />
          </div>
          <Select
            aria-label="Filter category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            <option value="all">All Categories</option>
            <option value="rice">Rice Lots</option>
            <option value="soybean">Soybean Lots</option>
            <option value="other">Other Lots</option>
          </Select>
          <Select
            aria-label="Filter QC status"
            value={qcStatus}
            onChange={(e) => setQcStatus(e.target.value)}
          >
            <option value="all">All QC Clearances</option>
            <option value="pass">QC Passed</option>
            <option value="conditional">Conditional Acceptance</option>
          </Select>
        </CardContent>
      </Card>

      {loading ? (
        <LoadingState label="Loading inventory lots..." />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Warehouse className="h-6 w-6" />}
          title="No QC-approved inventory lots found"
          description="Inventory is posted exclusively after Goods Receipts pass Quality Control inspection."
        />
      ) : (
        <Card surface="dimensional">
          <CardContent className="overflow-x-auto p-0">
            <table className="min-w-full divide-y divide-jd-border text-sm">
              <thead className="bg-jd-ice/80 text-left text-[11px] font-bold tracking-wider text-jd-deep uppercase">
                <tr>
                  <th className="px-5 py-3.5">Lot Code / Batch</th>
                  <th className="px-5 py-3.5">Commodity &amp; Grade</th>
                  <th className="px-5 py-3.5">Available Stock</th>
                  <th className="px-5 py-3.5">Storage Location</th>
                  <th className="px-5 py-3.5">Supplier / PO / GRN</th>
                  <th className="px-5 py-3.5">QC Clearance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-jd-border/70 bg-white">
                {items.map((lot) => (
                  <tr key={lot.id} className="hover:bg-jd-ice/35">
                    <td className="px-5 py-3.5">
                      <span className="font-mono font-bold text-jd-deep">{lot.lotCode}</span>
                      <div className="text-xs text-jd-muted">Batch: {lot.batchLotRef}</div>
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="font-bold text-jd-deep">{lot.productName}</div>
                      <div className="text-xs text-jd-muted">
                        <span className="uppercase">{lot.category}</span> &bull; {lot.grade}
                      </div>
                    </td>
                    <td className="px-5 py-3.5 font-mono text-base font-extrabold text-jd-blue tabular-nums">
                      {lot.quantityAvailable} {lot.unit}
                    </td>
                    <td className="px-5 py-3.5 text-xs font-medium text-jd-deep">
                      <div>{lot.storageLocation}</div>
                      <div className="text-jd-muted">Rec: {formatDateShort(lot.receivedDate)}</div>
                    </td>
                    <td className="px-5 py-3.5 text-xs text-jd-muted">
                      <div className="font-bold text-jd-deep">{lot.supplier.companyName}</div>
                      <div className="font-mono">
                        {lot.purchaseOrder.poNumber} &bull; {lot.goodsReceipt.grnNumber}
                      </div>
                    </td>
                    <td className="px-5 py-3.5">
                      <Badge tone={QC_RESULT_TONES[lot.qcStatus]}>
                        {QC_RESULT_LABELS[lot.qcStatus]}
                      </Badge>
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
