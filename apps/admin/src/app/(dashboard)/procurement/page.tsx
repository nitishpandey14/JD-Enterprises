'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Factory,
  FileSpreadsheet,
  ShieldAlert,
  Warehouse,
} from 'lucide-react';
import { ApiClientError, createApiClient } from '@jd/api-client';
import type { ProcurementDashboardKpis } from '@jd/shared';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  DonutBreakdownChart,
  EmptyState,
  KpiStatCard,
  LoadingState,
  useToast,
} from '@jd/ui';
import {
  SUPPLIER_VERIFIED_LABELS,
  SUPPLIER_VERIFIED_TONES,
} from '@/lib/procurement-types';
import { formatMoney } from '@/lib/rfq-quotation-types';

export default function AdminProcurementDashboardPage() {
  const { pushToast } = useToast();
  const [kpis, setKpis] = useState<ProcurementDashboardKpis | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const api = createApiClient();
      const data = await api.request<ProcurementDashboardKpis>('/admin/procurement/dashboard', {
        cache: 'no-store',
      });
      setKpis(data);
    } catch (err) {
      pushToast({
        title: 'Procurement dashboard unavailable',
        message: err instanceof ApiClientError ? err.message : 'Unable to fetch metrics',
        tone: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [pushToast]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading && !kpis) {
    return <LoadingState label="Loading procurement & supplier operations KPIs..." />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-jd-border pb-5">
        <div>
          <p className="text-[11px] font-bold tracking-[0.16em] text-jd-blue uppercase">
            Sourcing &amp; Supply Chain Control
          </p>
          <h1 className="mt-1 text-2xl font-extrabold text-jd-deep">
            Suppliers &amp; Procurement Dashboard
          </h1>
          <p className="mt-1 text-sm text-jd-muted">
            Rice &amp; Soybean mill sourcing, supplier verification, PO expenditure, QC clearance,
            and stock integration.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/suppliers">
            <Button variant="outline" size="sm">
              Suppliers ({kpis?.totalSuppliers ?? 0})
            </Button>
          </Link>
          <Link href="/procurement/requests">
            <Button variant="outline" size="sm">
              Procurement Requests
            </Button>
          </Link>
          <Link href="/procurement/purchase-orders">
            <Button size="sm">Purchase Orders</Button>
          </Link>
        </div>
      </div>

      {!kpis ? (
        <EmptyState
          title="No procurement telemetry available"
          description="Verify permissions or create initial supplier records."
        />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <KpiStatCard
              label="Total Suppliers"
              value={kpis.totalSuppliers}
              hint={`${kpis.activeSuppliers} active • ${kpis.pendingVerificationSuppliers} pending check`}
              icon={<Factory className="h-5 w-5" />}
              accent="blue"
            />
            <KpiStatCard
              label="Procurement Requests"
              value={kpis.totalProcurementRequests}
              hint={`${kpis.pendingPurchaseApprovals} pending purchase approvals`}
              icon={<ClipboardList className="h-5 w-5" />}
              accent="sky"
            />
            <KpiStatCard
              label="Open Purchase Orders"
              value={kpis.openPurchaseOrders}
              hint="Issued / Approved / Receiving"
              icon={<FileSpreadsheet className="h-5 w-5" />}
              accent="ice"
            />
            <KpiStatCard
              label="Awaiting QC Inspection"
              value={kpis.goodsAwaitingInspection}
              hint="Stock held until inspection passes"
              icon={<ClipboardCheck className="h-5 w-5" />}
              accent="deep"
            />
          </div>

          <div className="grid gap-6 lg:grid-cols-12">
            <Card surface="dimensional" className="lg:col-span-5">
              <CardHeader>
                <h2 className="text-base font-extrabold text-jd-deep">
                  Supplier &amp; PO Composition
                </h2>
              </CardHeader>
              <CardContent>
                <DonutBreakdownChart
                  centerValue={kpis.totalSuppliers}
                  centerLabel="Suppliers"
                  segments={[
                    {
                      label: 'Active Suppliers',
                      value: kpis.activeSuppliers,
                      color: '#287DB8',
                    },
                    {
                      label: 'Pending Verification',
                      value: kpis.pendingVerificationSuppliers,
                      color: '#78B9EA',
                    },
                    {
                      label: 'Pending PO Approvals',
                      value: kpis.pendingPurchaseApprovals,
                      color: '#174C75',
                    },
                    {
                      label: 'Goods Awaiting QC',
                      value: kpis.goodsAwaitingInspection,
                      color: '#93C5FD',
                    },
                  ]}
                />
              </CardContent>
            </Card>

            <Card surface="dimensional" className="lg:col-span-7">
              <CardHeader className="flex items-center justify-between">
                <h2 className="text-base font-extrabold text-jd-deep">
                  Procurement Expenditure &amp; Verified Payment Reconciliation
                </h2>
                <Badge tone="ice">Verified Outbound Ledger</Badge>
              </CardHeader>
              <CardContent>
                {kpis.expenditureByCurrency.length === 0 ? (
                  <p className="py-6 text-sm text-jd-muted">
                    No active Purchase Order expenditure recorded yet.
                  </p>
                ) : (
                  <div className="grid gap-4 sm:grid-cols-2">
                    {kpis.expenditureByCurrency.map((exp) => (
                      <div
                        key={exp.currency}
                        className="rounded-2xl border border-jd-border bg-jd-ice/55 p-4"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold tracking-wider text-jd-blue uppercase">
                            {exp.currency} Account
                          </span>
                          <Badge tone="blue">{exp.poCount} POs</Badge>
                        </div>
                        <p className="mt-2 text-2xl font-extrabold text-jd-deep tabular-nums">
                          {formatMoney(exp.committedTotal, exp.currency)}
                        </p>
                        <div className="mt-3 space-y-1 border-t border-jd-border pt-2.5 text-xs">
                          <div className="flex justify-between">
                            <span className="text-jd-muted">Verified Paid:</span>
                            <span className="font-bold text-emerald-700">
                              {formatMoney(exp.verifiedPaid, exp.currency)}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-jd-muted">Outstanding Payable:</span>
                            <span className="font-bold text-jd-deep">
                              {formatMoney(exp.outstandingBalance, exp.currency)}
                            </span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          <Card surface="dimensional">
            <CardHeader className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-extrabold text-jd-deep">
                Supplier Performance &amp; Quality Audit Summary
              </h2>
              <div className="flex gap-2">
                <Link href="/procurement/goods-receipts">
                  <Button variant="outline" size="sm">
                    <ClipboardCheck className="h-3.5 w-3.5" /> Inspect GRNs
                  </Button>
                </Link>
                <Link href="/procurement/inventory">
                  <Button variant="outline" size="sm">
                    <Warehouse className="h-3.5 w-3.5" /> View Stock Ledger
                  </Button>
                </Link>
              </div>
            </CardHeader>
            <CardContent className="overflow-x-auto p-0">
              {kpis.supplierPerformance.length === 0 ? (
                <p className="p-6 text-sm text-jd-muted">
                  Supplier performance rows appear once Purchase Orders and QC inspections are
                  logged.
                </p>
              ) : (
                <table className="min-w-full divide-y divide-jd-border text-sm">
                  <thead className="bg-jd-ice/80 text-left text-[11px] font-bold tracking-wider text-jd-deep uppercase">
                    <tr>
                      <th className="px-5 py-3.5">Supplier</th>
                      <th className="px-5 py-3.5">Verification</th>
                      <th className="px-5 py-3.5">Total POs</th>
                      <th className="px-5 py-3.5">Completed</th>
                      <th className="px-5 py-3.5">QC Pass / Fail</th>
                      <th className="px-5 py-3.5 text-right">Profile</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-jd-border/70 bg-white">
                    {kpis.supplierPerformance.map((sp) => (
                      <tr key={sp.supplierId} className="hover:bg-jd-ice/35">
                        <td className="px-5 py-3.5 font-bold text-jd-deep">{sp.companyName}</td>
                        <td className="px-5 py-3.5">
                          <Badge tone={SUPPLIER_VERIFIED_TONES[sp.verifiedStatus]}>
                            {SUPPLIER_VERIFIED_LABELS[sp.verifiedStatus]}
                          </Badge>
                        </td>
                        <td className="px-5 py-3.5 font-mono text-jd-deep">{sp.totalPos}</td>
                        <td className="px-5 py-3.5 font-mono text-jd-deep">{sp.completedPos}</td>
                        <td className="px-5 py-3.5">
                          <span className="inline-flex items-center gap-2 text-xs font-semibold">
                            <span className="inline-flex items-center gap-1 text-emerald-700">
                              <CheckCircle2 className="h-3.5 w-3.5" /> {sp.passedQcCount}
                            </span>
                            <span className="inline-flex items-center gap-1 text-red-700">
                              <ShieldAlert className="h-3.5 w-3.5" /> {sp.failedQcCount}
                            </span>
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <Link href={`/suppliers/${sp.supplierId}`}>
                            <Button size="sm" variant="outline">
                              Inspect
                            </Button>
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
