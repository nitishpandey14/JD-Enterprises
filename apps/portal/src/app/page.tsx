'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Bell,
  ClipboardList,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  KeyRound,
  Package,
  Plus,
  Shield,
  ShieldCheck,
} from 'lucide-react';
import { createApiClient } from '@jd/api-client';
import {
  COMPANY_INFO,
  ORDER_STATUS_LABELS,
  type OrderDto,
  type QuotationDto,
  type RfqDto,
} from '@jd/shared';
import {
  Badge,
  BrandLogo,
  Button,
  Card,
  CardContent,
  CardHeader,
  DonutBreakdownChart,
  KpiStatCard,
  LoadingState,
} from '@jd/ui';
import { PortalApiStatus } from '@/components/PortalApiStatus';
import { PortalShell } from '@/components/PortalShell';
import { usePortalAuth } from '@/lib/portal-auth-context';
import {
  formatDateShort,
  formatMoney,
  ORDER_STATUS_TONES,
  PAYMENT_STATUS_LABELS,
  QUOTATION_STATUS_LABELS,
  QUOTATION_STATUS_TONES,
  RFQ_STATUS_LABELS,
  RFQ_STATUS_TONES,
} from '@/lib/portal-types';

function AuthenticatedBuyerDashboard() {
  const { user } = usePortalAuth();
  const [rfqs, setRfqs] = useState<RfqDto[]>([]);
  const [quotations, setQuotations] = useState<QuotationDto[]>([]);
  const [orders, setOrders] = useState<OrderDto[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [companyName, setCompanyName] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const api = createApiClient();
    Promise.all([
      api.request<{ companyName: string }>('/portal/profile'),
      api.requestPaginated<RfqDto[]>('/portal/rfqs?limit=10'),
      api.requestPaginated<QuotationDto[]>('/portal/quotations?limit=10'),
      api.requestPaginated<OrderDto[]>('/portal/orders?limit=10'),
      api.request<Array<{ readAt: string | null }>>('/portal/notifications'),
    ])
      .then(([prof, rfqRes, qtRes, ordRes, notifs]) => {
        setCompanyName(prof.companyName);
        setRfqs(rfqRes.data);
        setQuotations(qtRes.data);
        setOrders(ordRes.data);
        setUnreadCount(notifs.filter((n) => !n.readAt).length);
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <LoadingState label="Loading your trade portal workspace..." />;
  }

  const awaitingResponse = quotations.filter(
    (q) => q.status === 'sent' || q.status === 'revised',
  );
  const acceptedCount = quotations.filter((q) => q.status === 'accepted').length;

  return (
    <div className="space-y-6">
      {/* Welcome Glass Header Strip */}
      <div className="relative overflow-hidden rounded-3xl border border-jd-border bg-gradient-to-br from-white via-jd-ice/80 to-jd-soft/45 p-6 shadow-elevated sm:p-8">
        <div
          className="pointer-events-none absolute -right-10 -top-10 h-44 w-44 rounded-full bg-jd-sky/20 blur-2xl"
          aria-hidden="true"
        />
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-[11px] font-bold tracking-[0.16em] text-jd-blue uppercase">
              Verified Importer Workspace
            </p>
            <h1 className="mt-1.5 text-2xl font-extrabold tracking-tight text-jd-deep sm:text-3xl">
              {companyName || user?.fullName} — Buyer Portal
            </h1>
            <p className="mt-1 text-sm text-jd-muted">
              Signed in as <strong className="text-jd-deep">{user?.email}</strong> &bull;
              Strictly isolated buyer environment.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/products">
              <Button variant="outline" size="sm">
                <Package className="h-4 w-4" /> Browse Commodities
              </Button>
            </Link>
            <Link href="/rfqs/new">
              <Button size="sm">
                <Plus className="h-4 w-4" />
                <span>Submit New RFQ</span>
              </Button>
            </Link>
          </div>
        </div>
      </div>

      {/* Sculpted KPI Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiStatCard
          label="My RFQs"
          value={rfqs.length}
          hint="Submitted commodity enquiries"
          icon={<FileText className="h-5 w-5" />}
          accent="blue"
        />
        <KpiStatCard
          label="Active Offers"
          value={awaitingResponse.length}
          hint={`${acceptedCount} accepted quotations`}
          icon={<FileSpreadsheet className="h-5 w-5" />}
          accent="sky"
        />
        <KpiStatCard
          label="Export Orders"
          value={orders.length}
          hint="Confirmed contracts"
          icon={<ClipboardList className="h-5 w-5" />}
          accent="ice"
        />
        <KpiStatCard
          label="Unread Alerts"
          value={unreadCount}
          hint="Quotation & shipment updates"
          icon={<Bell className="h-5 w-5" />}
          accent="deep"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <Card surface="dimensional" className="lg:col-span-5">
          <CardHeader>
            <h2 className="font-extrabold text-jd-deep">Account Activity Summary</h2>
          </CardHeader>
          <CardContent>
            <DonutBreakdownChart
              centerValue={rfqs.length + quotations.length + orders.length}
              centerLabel="Records"
              segments={[
                { label: 'Submitted RFQs', value: rfqs.length, color: '#78B9EA' },
                { label: 'Active Quotations', value: quotations.length, color: '#287DB8' },
                { label: 'Confirmed Orders', value: orders.length, color: '#174C75' },
              ]}
            />
          </CardContent>
        </Card>

        <Card surface="dimensional" className="lg:col-span-7">
          <CardHeader className="flex items-center justify-between">
            <span className="flex items-center gap-2 font-extrabold text-jd-deep">
              <FileSpreadsheet className="h-4 w-4 text-jd-blue" />
              Recent Quotations
            </span>
            <Link href="/quotations" className="text-xs font-bold text-jd-blue hover:underline">
              All Quotations &rarr;
            </Link>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            {quotations.length === 0 ? (
              <p className="text-jd-muted">No quotations dispatched yet.</p>
            ) : (
              quotations.slice(0, 4).map((q) => (
                <div
                  key={q.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-jd-border bg-jd-ice/35 p-3.5"
                >
                  <div>
                    <Link
                      href={`/quotations/${q.id}`}
                      className="font-mono font-bold text-jd-blue hover:underline"
                    >
                      {q.quoteNumber} (Rev #{q.revisionNumber})
                    </Link>
                    <p className="text-jd-muted">
                      {formatMoney(q.totalAmount, q.currency)} &bull; {q.incoterm} &bull; Valid until{' '}
                      {formatDateShort(q.validUntil)}
                    </p>
                  </div>
                  <Badge tone={QUOTATION_STATUS_TONES[q.status]}>
                    {QUOTATION_STATUS_LABELS[q.status]}
                  </Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card surface="dimensional">
          <CardHeader className="flex items-center justify-between">
            <span className="flex items-center gap-2 font-extrabold text-jd-deep">
              <FileText className="h-4 w-4 text-jd-blue" />
              Recent RFQs
            </span>
            <Link href="/rfqs" className="text-xs font-bold text-jd-blue hover:underline">
              All RFQs &rarr;
            </Link>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            {rfqs.length === 0 ? (
              <p className="text-jd-muted">Submit an RFQ to request commodity pricing.</p>
            ) : (
              rfqs.slice(0, 5).map((r) => (
                <div
                  key={r.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-jd-border bg-white p-3.5"
                >
                  <div>
                    <Link
                      href={`/rfqs/${r.id}`}
                      className="font-mono font-bold text-jd-blue hover:underline"
                    >
                      {r.rfqNumber}
                    </Link>
                    <p className="text-jd-muted">
                      {r.items.length} product(s) &bull; {r.destinationPort}, {r.destinationCountry}
                    </p>
                  </div>
                  <Badge tone={RFQ_STATUS_TONES[r.status]}>{RFQ_STATUS_LABELS[r.status]}</Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card surface="dimensional">
          <CardHeader className="flex items-center justify-between">
            <span className="flex items-center gap-2 font-extrabold text-jd-deep">
              <ClipboardList className="h-4 w-4 text-jd-blue" />
              Active Export Orders
            </span>
            <Link href="/orders" className="text-xs font-bold text-jd-blue hover:underline">
              All Orders &rarr;
            </Link>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            {orders.length === 0 ? (
              <p className="text-jd-muted">
                Confirmed orders from accepted quotations will appear here.
              </p>
            ) : (
              orders.slice(0, 5).map((ord) => (
                <div
                  key={ord.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-jd-border bg-white p-3.5"
                >
                  <div>
                    <Link
                      href={`/orders/${ord.id}`}
                      className="font-mono font-bold text-jd-blue hover:underline"
                    >
                      {ord.orderNumber}
                    </Link>
                    <p className="text-jd-muted">
                      {formatMoney(ord.totalAmount, ord.currency)} &bull; Payment:{' '}
                      {PAYMENT_STATUS_LABELS[ord.paymentStatus]} &bull; {ord.destinationPort}
                    </p>
                  </div>
                  <Badge tone={ORDER_STATUS_TONES[ord.orderStatus]}>
                    {ORDER_STATUS_LABELS[ord.orderStatus]}
                  </Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default function BuyerPortalHomePage() {
  const { user, loading } = usePortalAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-white via-jd-ice to-white p-6">
        <LoadingState label="Checking Buyer Portal session..." />
      </div>
    );
  }

  if (user) {
    return (
      <PortalShell>
        <AuthenticatedBuyerDashboard />
      </PortalShell>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-white">
      <header className="sticky top-0 z-30 border-b border-jd-border bg-white/92 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 py-4">
          <BrandLogo subtitle="Buyer Trade Portal" />
          <div className="flex items-center gap-3">
            <PortalApiStatus />
            <Link href="/login">
              <Button size="sm">
                <span>Sign In</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </div>
        </div>
      </header>

      <main className="relative flex flex-1 items-center overflow-hidden bg-gradient-to-br from-white via-jd-ice/75 to-jd-soft/45 px-6 py-16">
        <div className="mx-auto grid w-full max-w-7xl gap-12 lg:grid-cols-12 lg:items-center">
          <div className="space-y-6 lg:col-span-6">
            <Badge tone="ice">
              <ShieldCheck className="h-3.5 w-3.5 text-jd-blue" />
              B2B Buyer Trade Workspace
            </Badge>
            <h1 className="text-3xl font-extrabold tracking-[-0.03em] text-jd-deep sm:text-5xl">
              Private B2B Export Trade Portal
            </h1>
            <p className="text-base leading-relaxed text-jd-muted sm:text-lg">
              Registered international buyers of {COMPANY_INFO.name} gain isolated access to
              submit multi-product RFQs, review commercial quotations, compare revisions, track
              export orders, and download authorized shipping documents.
            </p>
            <div className="flex flex-wrap items-center gap-4 pt-1">
              <Link href="/login">
                <Button size="lg">
                  <span>Sign In to Buyer Portal</span>
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <a
                href={`mailto:${COMPANY_INFO.email}`}
                className="text-sm font-bold text-jd-blue hover:underline"
              >
                Request Onboarding ({COMPANY_INFO.email})
              </a>
            </div>

            <div className="grid gap-4 pt-4 sm:grid-cols-2">
              <Card surface="glass">
                <CardContent className="space-y-1.5 p-4">
                  <FileText className="h-4 w-4 text-jd-blue" />
                  <h2 className="text-xs font-extrabold text-jd-deep">Multi-Product RFQs</h2>
                  <p className="text-xs text-jd-muted">
                    Specify Rice &amp; Soybean grades, packaging, destination port &amp; timelines.
                  </p>
                </CardContent>
              </Card>
              <Card surface="glass">
                <CardContent className="space-y-1.5 p-4">
                  <Shield className="h-4 w-4 text-jd-blue" />
                  <h2 className="text-xs font-extrabold text-jd-deep">Strict Tenant Isolation</h2>
                  <p className="text-xs text-jd-muted">
                    Isolated visibility covering only your own offers, orders &amp; documents.
                  </p>
                </CardContent>
              </Card>
              <Card surface="glass">
                <CardContent className="space-y-1.5 p-4">
                  <FileCheck2 className="h-4 w-4 text-jd-blue" />
                  <h2 className="text-xs font-extrabold text-jd-deep">PDF Offers &amp; Revisions</h2>
                  <p className="text-xs text-jd-muted">
                    Compare revised offers, request clarification, or confirm acceptance online.
                  </p>
                </CardContent>
              </Card>
              <Card surface="glass">
                <CardContent className="space-y-1.5 p-4">
                  <KeyRound className="h-4 w-4 text-jd-blue" />
                  <h2 className="text-xs font-extrabold text-jd-deep">Controlled Onboarding</h2>
                  <p className="text-xs text-jd-muted">
                    Activated buyer credentials linked directly to verified importer profiles.
                  </p>
                </CardContent>
              </Card>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="overflow-hidden rounded-3xl border border-white bg-white/90 p-3 shadow-dimensional backdrop-blur-md">
              <img
                src="/assets/images/logistics-3d-global.jpg"
                alt="3D architectural trade portal overview"
                className="aspect-[4/3] w-full rounded-2xl object-cover"
              />
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
