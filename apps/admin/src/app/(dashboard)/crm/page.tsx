'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  BarChart3,
  Building2,
  CalendarClock,
  CheckCircle2,
  Inbox,
  RefreshCw,
  Sparkles,
  TrendingUp,
  XCircle,
} from 'lucide-react';
import { createApiClient, ApiClientError } from '@jd/api-client';
import { PERMISSIONS, type CrmDashboardKpis } from '@jd/shared';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  EmptyState,
  Input,
  LoadingState,
  useToast,
} from '@jd/ui';
import { useAdminAuth } from '@/lib/auth-context';
import { LEAD_STAGE_LABELS, SOURCE_LABELS } from '@/lib/crm-types';

function HorizontalBar({
  label,
  count,
  max,
  colorClass = 'bg-jd-blue',
}: {
  label: string;
  count: number;
  max: number;
  colorClass?: string;
}) {
  const pct = max > 0 ? Math.max(count > 0 ? 4 : 0, Math.round((count / max) * 100)) : 0;
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs">
        <span className="truncate font-medium text-jd-navy">{label}</span>
        <span className="ml-2 shrink-0 font-mono font-semibold text-jd-ink">{count}</span>
      </div>
      <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
        <div
          className={`h-full rounded-full transition-all ${colorClass}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

export default function CrmDashboardPage() {
  const { hasPermission } = useAdminAuth();
  const { pushToast } = useToast();

  const [kpis, setKpis] = useState<CrmDashboardKpis | null>(null);
  const [loading, setLoading] = useState(true);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const api = createApiClient();
      const qs = new URLSearchParams();
      if (dateFrom) qs.set('dateFrom', new Date(`${dateFrom}T00:00:00.000Z`).toISOString());
      if (dateTo) qs.set('dateTo', new Date(`${dateTo}T23:59:59.999Z`).toISOString());
      const queryStr = qs.toString() ? `?${qs.toString()}` : '';
      const data = await api.request<CrmDashboardKpis>(`/admin/crm/dashboard${queryStr}`, {
        cache: 'no-store',
      });
      setKpis(data);
    } catch (err) {
      pushToast({
        title: 'CRM dashboard unavailable',
        message: err instanceof ApiClientError ? err.message : 'Unable to load CRM KPIs',
        tone: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [dateFrom, dateTo, pushToast]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  function resetFilters() {
    setDateFrom('');
    setDateTo('');
  }

  const maxStatusCount = kpis ? Math.max(1, ...kpis.byStatus.map((s) => s.count)) : 1;
  const maxSourceCount = kpis ? Math.max(1, ...kpis.bySource.map((s) => s.count)) : 1;
  const maxCountryCount = kpis ? Math.max(1, ...kpis.byCountry.map((c) => c.count)) : 1;
  const maxTrendCount = kpis
    ? Math.max(1, ...kpis.monthlyTrend.map((m) => Math.max(m.enquiries, m.converted)))
    : 1;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <div className="flex items-center gap-2">
            <BarChart3 className="h-6 w-6 text-jd-blue" />
            <h1 className="text-2xl font-bold text-jd-navy">Enquiry &amp; Buyer CRM Dashboard</h1>
          </div>
          <p className="mt-1 text-sm text-jd-ink/75">
            Real-time export enquiry pipeline, lead qualification rates, active buyers, and follow-up
            reminders across international markets.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {hasPermission(PERMISSIONS.ENQUIRIES_READ) ? (
            <Link href="/crm/enquiries">
              <Button variant="primary" size="sm">
                <Inbox className="h-4 w-4" />
                <span>Manage Enquiries</span>
              </Button>
            </Link>
          ) : null}
          {hasPermission(PERMISSIONS.BUYERS_READ) ? (
            <Link href="/crm/buyers">
              <Button variant="outline" size="sm">
                <Building2 className="h-4 w-4" />
                <span>Buyers Directory</span>
              </Button>
            </Link>
          ) : null}
        </div>
      </div>

      {/* Date Filter Bar */}
      <Card>
        <CardContent className="flex flex-wrap items-end gap-4 p-4">
          <div className="space-y-1">
            <label htmlFor="crm-date-from" className="text-xs font-semibold text-jd-navy">
              From Date
            </label>
            <Input
              id="crm-date-from"
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="w-44"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="crm-date-to" className="text-xs font-semibold text-jd-navy">
              To Date
            </label>
            <Input
              id="crm-date-to"
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="w-44"
            />
          </div>
          <Button type="button" variant="outline" size="sm" onClick={loadDashboard}>
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Refresh</span>
          </Button>
          {(dateFrom || dateTo) ? (
            <Button type="button" variant="ghost" size="sm" onClick={resetFilters}>
              Clear Dates
            </Button>
          ) : null}
        </CardContent>
      </Card>

      {loading && !kpis ? (
        <LoadingState label="Loading CRM analytics..." />
      ) : !kpis ? (
        <EmptyState title="Unable to load CRM metrics" description="Please refresh to retry." />
      ) : (
        <>
          {/* 8 Primary KPI Cards */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardContent className="p-5">
                <div className="flex items-center justify-between text-xs font-semibold text-jd-ink/65 uppercase">
                  <span>Total Enquiries</span>
                  <Inbox className="h-4 w-4 text-jd-blue" />
                </div>
                <p className="mt-2 text-3xl font-bold text-jd-navy">{kpis.totalEnquiries}</p>
                <p className="mt-1 text-xs text-jd-ink/70">
                  Avg Lead Score: <span className="font-semibold">{kpis.averageLeadScore}/100</span>
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-5">
                <div className="flex items-center justify-between text-xs font-semibold text-jd-ink/65 uppercase">
                  <span>New Enquiries</span>
                  <Badge tone="blue">Action Needed</Badge>
                </div>
                <p className="mt-2 text-3xl font-bold text-jd-blue">{kpis.newEnquiries}</p>
                <Link
                  href="/crm/enquiries?status=new"
                  className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-jd-blue hover:underline"
                >
                  Review New Queue <ArrowRight className="h-3 w-3" />
                </Link>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-5">
                <div className="flex items-center justify-between text-xs font-semibold text-jd-ink/65 uppercase">
                  <span>Qualified Leads</span>
                  <Sparkles className="h-4 w-4 text-jd-gold" />
                </div>
                <p className="mt-2 text-3xl font-bold text-jd-navy">{kpis.qualifiedLeads}</p>
                <Link
                  href="/crm/leads"
                  className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-jd-blue hover:underline"
                >
                  Open Lead Pipeline <ArrowRight className="h-3 w-3" />
                </Link>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-5">
                <div className="flex items-center justify-between text-xs font-semibold text-jd-ink/65 uppercase">
                  <span>Active Buyers</span>
                  <Building2 className="h-4 w-4 text-emerald-700" />
                </div>
                <p className="mt-2 text-3xl font-bold text-jd-navy">{kpis.activeBuyers}</p>
                <p className="mt-1 text-xs text-jd-ink/70">
                  Total Profiles: <span className="font-semibold">{kpis.totalBuyers}</span>
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-5">
                <div className="flex items-center justify-between text-xs font-semibold text-jd-ink/65 uppercase">
                  <span>Pending Follow-Ups</span>
                  <CalendarClock className="h-4 w-4 text-amber-700" />
                </div>
                <p className="mt-2 text-3xl font-bold text-jd-navy">{kpis.pendingFollowUps}</p>
                <div className="mt-1 flex items-center gap-2 text-xs">
                  {kpis.overdueFollowUps > 0 ? (
                    <Badge tone="danger">{kpis.overdueFollowUps} Overdue</Badge>
                  ) : (
                    <span className="text-emerald-700">0 Overdue</span>
                  )}
                  <Link href="/crm/follow-ups" className="font-semibold text-jd-blue hover:underline">
                    Queue
                  </Link>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-5">
                <div className="flex items-center justify-between text-xs font-semibold text-jd-ink/65 uppercase">
                  <span>Converted Enquiries</span>
                  <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                </div>
                <p className="mt-2 text-3xl font-bold text-emerald-700">
                  {kpis.convertedEnquiries}
                </p>
                <p className="mt-1 text-xs text-jd-ink/70">Converted to Buyer / Deal</p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-5">
                <div className="flex items-center justify-between text-xs font-semibold text-jd-ink/65 uppercase">
                  <span>Lost Enquiries</span>
                  <XCircle className="h-4 w-4 text-red-700" />
                </div>
                <p className="mt-2 text-3xl font-bold text-red-700">{kpis.lostEnquiries}</p>
                <p className="mt-1 text-xs text-jd-ink/70">Closed without conversion</p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-5">
                <div className="flex items-center justify-between text-xs font-semibold text-jd-ink/65 uppercase">
                  <span>Conversion Rate</span>
                  <TrendingUp className="h-4 w-4 text-jd-gold" />
                </div>
                <p className="mt-2 text-3xl font-bold text-jd-navy">
                  {kpis.conversionRatePercent}%
                </p>
                <p className="mt-1 text-xs text-jd-ink/70">Converted / Active Enquiries</p>
              </CardContent>
            </Card>
          </div>

          {/* Breakdown Charts */}
          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader className="flex items-center justify-between">
                <span className="font-bold text-jd-deep">Enquiries by Pipeline Status</span>
                <Badge tone="ice">{kpis.byStatus.length} Statuses</Badge>
              </CardHeader>
              <CardContent className="space-y-3">
                {kpis.byStatus.map((item) => (
                  <HorizontalBar
                    key={item.status}
                    label={item.label}
                    count={item.count}
                    max={maxStatusCount}
                    colorClass={
                      item.status === 'converted'
                        ? 'bg-emerald-600'
                        : item.status === 'lost'
                          ? 'bg-red-600'
                          : item.status === 'qualified'
                            ? 'bg-jd-sky'
                            : 'bg-jd-blue'
                    }
                  />
                ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex items-center justify-between">
                <span className="font-bold text-jd-navy">Enquiry Acquisition by Source</span>
                <Badge tone="blue">{kpis.bySource.length} Channels</Badge>
              </CardHeader>
              <CardContent className="space-y-3">
                {kpis.bySource.length === 0 ? (
                  <p className="text-sm text-jd-ink/65">No enquiry source metrics in selected range.</p>
                ) : (
                  kpis.bySource.map((item) => (
                    <HorizontalBar
                      key={item.source}
                      label={SOURCE_LABELS[item.source] ?? item.source}
                      count={item.count}
                      max={maxSourceCount}
                      colorClass="bg-jd-navy"
                    />
                  ))
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex items-center justify-between">
                <span className="font-bold text-jd-navy">Top Destination Countries</span>
                <Badge tone="gold">{kpis.byCountry.length} Markets</Badge>
              </CardHeader>
              <CardContent className="space-y-3">
                {kpis.byCountry.length === 0 ? (
                  <p className="text-sm text-jd-ink/65">No country breakdown available yet.</p>
                ) : (
                  kpis.byCountry.map((c) => (
                    <HorizontalBar
                      key={c.country}
                      label={c.country}
                      count={c.count}
                      max={maxCountryCount}
                      colorClass="bg-jd-gold"
                    />
                  ))
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex items-center justify-between">
                <span className="font-bold text-jd-navy">Monthly Enquiry vs Conversion Trend</span>
                <span className="text-xs text-jd-muted">
                  Blue: Enquiries &bull; Sky Blue: Converted
                </span>
              </CardHeader>
              <CardContent>
                {kpis.monthlyTrend.length === 0 ? (
                  <p className="text-sm text-jd-ink/65">No monthly trend points in selected range.</p>
                ) : (
                  <div className="space-y-3">
                    {kpis.monthlyTrend.map((m) => {
                      const ePct = Math.round((m.enquiries / maxTrendCount) * 100);
                      const cPct = Math.round((m.converted / maxTrendCount) * 100);
                      return (
                        <div key={m.month} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-mono font-semibold text-jd-navy">{m.month}</span>
                            <span className="text-jd-ink/80">
                              {m.enquiries} enquiries / {m.converted} converted
                            </span>
                          </div>
                          <div className="space-y-1 rounded bg-slate-50 p-1.5">
                            <div className="h-2 w-full overflow-hidden rounded bg-slate-200">
                              <div
                                className="h-full rounded bg-jd-blue"
                                style={{ width: `${Math.max(m.enquiries > 0 ? 4 : 0, ePct)}%` }}
                              />
                            </div>
                            <div className="h-2 w-full overflow-hidden rounded bg-slate-200">
                              <div
                                className="h-full rounded bg-jd-gold"
                                style={{ width: `${Math.max(m.converted > 0 ? 4 : 0, cPct)}%` }}
                              />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {kpis.byLeadStage.length > 0 ? (
                  <div className="mt-5 border-t border-slate-100 pt-4">
                    <p className="mb-2 text-xs font-bold text-jd-navy uppercase">
                      Lead Stage Distribution
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {kpis.byLeadStage.map((st) => (
                        <Badge key={st.stage} tone="neutral">
                          {LEAD_STAGE_LABELS[st.stage] ?? st.stage}: {st.count}
                        </Badge>
                      ))}
                    </div>
                  </div>
                ) : null}
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
