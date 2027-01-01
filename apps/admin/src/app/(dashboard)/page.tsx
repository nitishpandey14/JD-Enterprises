'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  ArrowRight,
  BarChart3,
  Building2,
  ClipboardList,
  Factory,
  FileSpreadsheet,
  Globe,
  Lock,
  Package,
  ShieldCheck,
  Ship,
  Users,
  Warehouse,
} from 'lucide-react';
import { createApiClient } from '@jd/api-client';
import {
  PERMISSIONS,
  type CrmDashboardKpis,
  type OrderDashboardKpis,
  type ProcurementDashboardKpis,
  type RfqQuotationDashboardKpis,
} from '@jd/shared';
import {
  Badge,
  Card,
  CardContent,
  CardHeader,
  DonutBreakdownChart,
  HorizontalMetricBar,
  KpiStatCard,
} from '@jd/ui';
import { useAdminAuth } from '@/lib/auth-context';

export default function AdminDashboardPage() {
  const { user, hasPermission } = useAdminAuth();

  const [crm, setCrm] = useState<CrmDashboardKpis | null>(null);
  const [quotes, setQuotes] = useState<RfqQuotationDashboardKpis | null>(null);
  const [orders, setOrders] = useState<OrderDashboardKpis | null>(null);
  const [procurement, setProcurement] = useState<ProcurementDashboardKpis | null>(null);

  useEffect(() => {
    if (!user) return;
    const api = createApiClient();
    if (hasPermission(PERMISSIONS.ENQUIRIES_READ) || hasPermission(PERMISSIONS.CRM_READ)) {
      api.request<CrmDashboardKpis>('/admin/crm/dashboard', { cache: 'no-store' }).then(setCrm).catch(() => {});
    }
    if (hasPermission(PERMISSIONS.QUOTATIONS_READ) || hasPermission(PERMISSIONS.RFQS_READ)) {
      api
        .request<RfqQuotationDashboardKpis>('/admin/quotations/dashboard', { cache: 'no-store' })
        .then(setQuotes)
        .catch(() => {});
    }
    if (hasPermission(PERMISSIONS.ORDERS_READ)) {
      api
        .request<OrderDashboardKpis>('/admin/orders/dashboard', { cache: 'no-store' })
        .then(setOrders)
        .catch(() => {});
    }
    if (hasPermission(PERMISSIONS.PROCUREMENTS_READ) || hasPermission(PERMISSIONS.SUPPLIERS_READ)) {
      api
        .request<ProcurementDashboardKpis>('/admin/procurement/dashboard', { cache: 'no-store' })
        .then(setProcurement)
        .catch(() => {});
    }
  }, [hasPermission, user]);

  return (
    <div className="space-y-8">
      {/* Executive Welcome Hero Strip */}
      <div className="relative overflow-hidden rounded-3xl border border-jd-border bg-gradient-to-br from-white via-jd-ice/80 to-jd-soft/45 p-6 shadow-elevated sm:p-8">
        <div
          className="pointer-events-none absolute -right-10 -top-10 h-44 w-44 rounded-full bg-jd-sky/20 blur-2xl"
          aria-hidden="true"
        />
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-[11px] font-bold tracking-[0.16em] text-jd-blue uppercase">
              JD Enterprises Trade Control Center
            </p>
            <h1 className="mt-1.5 text-2xl font-extrabold tracking-tight text-jd-deep sm:text-3xl">
              Welcome back, {user?.fullName}
            </h1>
            <p className="mt-1 text-sm text-jd-muted">
              Role: <strong className="text-jd-deep">{user?.roleDisplayName}</strong> &bull;
              Bhopal Export Operations Console
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={user?.mfaEnabled ? 'success' : 'warning'}>
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              {user?.mfaEnabled ? 'TOTP MFA Enabled' : 'MFA Not Enabled'}
            </Badge>
            <Badge tone="blue">{user?.permissions.length ?? 0} Permission Grants</Badge>
          </div>
        </div>
      </div>

      {/* Live Multi-Module KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {crm ? (
          <KpiStatCard
            label="Total Enquiries"
            value={crm.totalEnquiries}
            hint={`${crm.newEnquiries} new • ${crm.activeBuyers} active buyers`}
            icon={<Building2 className="h-5 w-5" />}
            accent="blue"
          />
        ) : null}
        {quotes ? (
          <KpiStatCard
            label="Quotations Sent"
            value={quotes.quotationsSent}
            hint={`${quotes.acceptedQuotations} accepted • ${quotes.totalRfqs} total RFQs`}
            icon={<FileSpreadsheet className="h-5 w-5" />}
            accent="sky"
          />
        ) : null}
        {orders ? (
          <KpiStatCard
            label="Export Orders"
            value={orders.totalOrders}
            hint={`${orders.confirmedOrders + orders.inExecutionOrders} active • ${orders.advancePendingOrders} awaiting pay`}
            icon={<ClipboardList className="h-5 w-5" />}
            accent="ice"
          />
        ) : null}
        {procurement ? (
          <KpiStatCard
            label="Registered Suppliers"
            value={procurement.totalSuppliers}
            hint={`${procurement.openPurchaseOrders} open POs • ${procurement.goodsAwaitingInspection} awaiting QC`}
            icon={<Factory className="h-5 w-5" />}
            accent="deep"
          />
        ) : null}
      </div>

      {/* Visual Telemetry Panels */}
      {crm || quotes || orders || procurement ? (
        <div className="grid gap-6 lg:grid-cols-2">
          {quotes || orders ? (
            <Card surface="dimensional">
              <CardHeader className="flex items-center justify-between">
                <h2 className="text-base font-extrabold text-jd-deep">
                  Trade Pipeline Overview
                </h2>
                <span className="text-xs font-semibold text-jd-blue">Live MongoDB Counts</span>
              </CardHeader>
              <CardContent>
                <DonutBreakdownChart
                  centerValue={(quotes?.totalRfqs ?? 0) + (orders?.totalOrders ?? 0)}
                  centerLabel="Active Deals"
                  segments={[
                    { label: 'RFQs Logged', value: quotes?.totalRfqs ?? 0, color: '#78B9EA' },
                    {
                      label: 'Quotations Sent',
                      value: quotes?.quotationsSent ?? 0,
                      color: '#287DB8',
                    },
                    {
                      label: 'Orders Confirmed',
                      value: orders?.confirmedOrders ?? 0,
                      color: '#174C75',
                    },
                    {
                      label: 'POs Open',
                      value: procurement?.openPurchaseOrders ?? 0,
                      color: '#93C5FD',
                    },
                  ]}
                />
              </CardContent>
            </Card>
          ) : null}

          {crm || procurement ? (
            <Card surface="dimensional">
              <CardHeader className="flex items-center justify-between">
                <h2 className="text-base font-extrabold text-jd-deep">
                  Sourcing &amp; CRM Funnel Health
                </h2>
                <span className="text-xs font-semibold text-jd-blue">Operations Queue</span>
              </CardHeader>
              <CardContent className="space-y-4">
                <HorizontalMetricBar
                  label="New Buyer Enquiries"
                  count={crm?.newEnquiries ?? 0}
                  max={Math.max(10, crm?.totalEnquiries ?? 10)}
                />
                <HorizontalMetricBar
                  label="Active Buyers"
                  count={crm?.activeBuyers ?? 0}
                  max={Math.max(10, crm?.activeBuyers ?? 10)}
                />
                <HorizontalMetricBar
                  label="Pending Supplier Verifications"
                  count={procurement?.pendingVerificationSuppliers ?? 0}
                  max={Math.max(5, procurement?.totalSuppliers ?? 5)}
                />
                <HorizontalMetricBar
                  label="Goods Receipts Awaiting QC"
                  count={procurement?.goodsAwaitingInspection ?? 0}
                  max={Math.max(5, procurement?.openPurchaseOrders ?? 5)}
                />
              </CardContent>
            </Card>
          ) : null}
        </div>
      ) : null}

      {/* Module Workspace Launchpad */}
      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {hasPermission(PERMISSIONS.ENQUIRIES_READ) || hasPermission(PERMISSIONS.BUYERS_READ) ? (
          <Card surface="dimensional">
            <CardHeader className="flex items-center justify-between">
              <span className="flex items-center gap-2 font-extrabold text-jd-deep">
                <BarChart3 className="h-4 w-4 text-jd-blue" />
                Enquiries &amp; Buyer CRM
              </span>
              <Badge tone="blue">CRM</Badge>
            </CardHeader>
            <CardContent className="space-y-3 text-sm text-jd-muted">
              <p>
                Track buyer RFQs, assign trade specialists, manage follow-ups, score leads,
                export CSV/Excel, and maintain buyer profiles.
              </p>
              <Link
                href="/crm"
                className="inline-flex items-center gap-1.5 font-bold text-jd-blue hover:text-jd-deep"
              >
                <span>Open CRM Dashboard</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </CardContent>
          </Card>
        ) : null}

        {hasPermission(PERMISSIONS.RFQS_READ) || hasPermission(PERMISSIONS.QUOTATIONS_READ) ? (
          <Card surface="dimensional">
            <CardHeader className="flex items-center justify-between">
              <span className="flex items-center gap-2 font-extrabold text-jd-deep">
                <FileSpreadsheet className="h-4 w-4 text-jd-blue" />
                RFQs &amp; Quotations
              </span>
              <Badge tone="blue">Quotes</Badge>
            </CardHeader>
            <CardContent className="space-y-3 text-sm text-jd-muted">
              <p>
                Manage multi-item buyer RFQs, build commercial offers, generate branded PDF
                quotations, track revisions, and inspect buyer acceptance.
              </p>
              <Link
                href="/quotations/dashboard"
                className="inline-flex items-center gap-1.5 font-bold text-jd-blue hover:text-jd-deep"
              >
                <span>Open Quotations Console</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </CardContent>
          </Card>
        ) : null}

        {hasPermission(PERMISSIONS.ORDERS_READ) ? (
          <Card surface="dimensional">
            <CardHeader className="flex items-center justify-between">
              <span className="flex items-center gap-2 font-extrabold text-jd-deep">
                <ClipboardList className="h-4 w-4 text-jd-blue" />
                Export Orders
              </span>
              <Badge tone="blue">Orders</Badge>
            </CardHeader>
            <CardContent className="space-y-3 text-sm text-jd-muted">
              <p>
                Convert accepted quotations into orders with locked commercial snapshots, track
                fulfillment milestones, manage payments, and generate branded order PDFs.
              </p>
              <Link
                href="/orders/dashboard"
                className="inline-flex items-center gap-1.5 font-bold text-jd-blue hover:text-jd-deep"
              >
                <span>Open Orders Console</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </CardContent>
          </Card>
        ) : null}

        {hasPermission(PERMISSIONS.SUPPLIERS_READ) ||
        hasPermission(PERMISSIONS.PROCUREMENTS_READ) ? (
          <Card surface="dimensional">
            <CardHeader className="flex items-center justify-between">
              <span className="flex items-center gap-2 font-extrabold text-jd-deep">
                <Factory className="h-4 w-4 text-jd-blue" />
                Suppliers &amp; Procurement
              </span>
              <Badge tone="sky">Sourcing</Badge>
            </CardHeader>
            <CardContent className="space-y-3 text-sm text-jd-muted">
              <p>
                Verify Rice &amp; Soybean mills, compare supplier quotes, issue Purchase Orders,
                record QC inspections, update inventory lots, and reconcile payments.
              </p>
              <Link
                href="/procurement"
                className="inline-flex items-center gap-1.5 font-bold text-jd-blue hover:text-jd-deep"
              >
                <span>Open Procurement Console</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </CardContent>
          </Card>
        ) : null}

        {hasPermission(PERMISSIONS.INVENTORY_READ) ||
        hasPermission(PERMISSIONS.PROCUREMENTS_READ) ? (
          <Card surface="dimensional">
            <CardHeader className="flex items-center justify-between">
              <span className="flex items-center gap-2 font-extrabold text-jd-deep">
                <Warehouse className="h-4 w-4 text-jd-blue" />
                Inventory &amp; QC Ledger
              </span>
              <Badge tone="ice">Stock</Badge>
            </CardHeader>
            <CardContent className="space-y-3 text-sm text-jd-muted">
              <p>
                Inspect goods receipts with moisture &amp; broken-grain tolerances and audit
                QC-cleared commodity lots in stock.
              </p>
              <Link
                href="/procurement/inventory"
                className="inline-flex items-center gap-1.5 font-bold text-jd-blue hover:text-jd-deep"
              >
                <span>Open Inventory Ledger</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </CardContent>
          </Card>
        ) : null}

        {hasPermission(PERMISSIONS.SHIPMENTS_READ) || hasPermission(PERMISSIONS.DOCUMENTS_READ) ? (
          <Card surface="dimensional">
            <CardHeader className="flex items-center justify-between">
              <span className="flex items-center gap-2 font-extrabold text-jd-deep">
                <Ship className="h-4 w-4 text-jd-blue" />
                Shipments &amp; Export Docs
              </span>
              <Badge tone="ice">Logistics</Badge>
            </CardHeader>
            <CardContent className="space-y-3 text-sm text-jd-muted">
              <p>
                Schedule container sailings, track milestones, verify export checklists, and
                issue Commercial Invoice &amp; Packing List PDFs.
              </p>
              <Link
                href="/shipments"
                className="inline-flex items-center gap-1.5 font-bold text-jd-blue hover:text-jd-deep"
              >
                <span>Open Shipments Console</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </CardContent>
          </Card>
        ) : null}

        {hasPermission(PERMISSIONS.PRODUCTS_READ) ? (
          <Card surface="dimensional">
            <CardHeader className="flex items-center justify-between">
              <span className="flex items-center gap-2 font-extrabold text-jd-deep">
                <Package className="h-4 w-4 text-jd-blue" />
                Product Management
              </span>
              <Badge tone="ice">Catalogue</Badge>
            </CardHeader>
            <CardContent className="space-y-3 text-sm text-jd-muted">
              <p>
                Manage Rice &amp; Soybean grades, specifications, MOQs, packaging options, image
                galleries, SEO, and publishing.
              </p>
              <Link
                href="/products"
                className="inline-flex items-center gap-1.5 font-bold text-jd-blue hover:text-jd-deep"
              >
                <span>Open Product Catalogue</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </CardContent>
          </Card>
        ) : null}

        {hasPermission(PERMISSIONS.CMS_READ) ? (
          <Card surface="dimensional">
            <CardHeader className="flex items-center justify-between">
              <span className="flex items-center gap-2 font-extrabold text-jd-deep">
                <Globe className="h-4 w-4 text-jd-blue" />
                Website Management (17 Modules)
              </span>
              <Badge tone="sky">CMS</Badge>
            </CardHeader>
            <CardContent className="space-y-3 text-sm text-jd-muted">
              <p>
                Visual Homepage &amp; Page Builder, Header, Footer, Nav, Hero Slider, Media
                Library, Theme, SEO, Preview &amp; Rollback.
              </p>
              <Link
                href="/cms"
                className="inline-flex items-center gap-1.5 font-bold text-jd-blue hover:text-jd-deep"
              >
                <span>Open Website Console</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </CardContent>
          </Card>
        ) : null}

        {hasPermission(PERMISSIONS.USERS_READ) ? (
          <Card surface="dimensional">
            <CardHeader className="flex items-center justify-between">
              <span className="flex items-center gap-2 font-extrabold text-jd-deep">
                <Users className="h-4 w-4 text-jd-blue" />
                Staff &amp; RBAC
              </span>
              <Badge tone="navy">Access</Badge>
            </CardHeader>
            <CardContent className="space-y-3 text-sm text-jd-muted">
              <p>Create staff accounts, assign roles, revoke sessions, and reset user MFA.</p>
              <Link
                href="/staff"
                className="inline-flex items-center gap-1.5 font-bold text-jd-blue hover:text-jd-deep"
              >
                <span>Open Staff &amp; Roles</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </CardContent>
          </Card>
        ) : null}

        {hasPermission(PERMISSIONS.AUDIT_READ) ? (
          <Card surface="dimensional">
            <CardHeader className="flex items-center justify-between">
              <span className="flex items-center gap-2 font-extrabold text-jd-deep">
                <Activity className="h-4 w-4 text-jd-blue" />
                Security Audit Logs
              </span>
              <Badge tone="navy">Audit</Badge>
            </CardHeader>
            <CardContent className="space-y-3 text-sm text-jd-muted">
              <p>
                Inspect logins, MFA verifications, CMS publishes, product updates, and RBAC events.
              </p>
              <Link
                href="/audit-logs"
                className="inline-flex items-center gap-1.5 font-bold text-jd-blue hover:text-jd-deep"
              >
                <span>Inspect Audit Logs</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </CardContent>
          </Card>
        ) : null}

        <Card surface="dimensional">
          <CardHeader className="flex items-center justify-between">
            <span className="flex items-center gap-2 font-extrabold text-jd-deep">
              <Lock className="h-4 w-4 text-jd-blue" />
              Account Security
            </span>
            <Badge tone="blue">Self-Service</Badge>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-jd-muted">
            <p>Rotate your password, review active sessions, or configure TOTP MFA.</p>
            <Link
              href="/security"
              className="inline-flex items-center gap-1.5 font-bold text-jd-blue hover:text-jd-deep"
            >
              <span>Manage Security</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
