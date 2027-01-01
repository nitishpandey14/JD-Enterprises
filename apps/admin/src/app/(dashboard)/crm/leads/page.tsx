'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, ExternalLink, Settings2, Sparkles, TrendingUp } from 'lucide-react';
import { createApiClient, ApiClientError } from '@jd/api-client';
import { LEAD_STAGES, PERMISSIONS, type CrmConfigData, type LeadStage } from '@jd/shared';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  EmptyState,
  LoadingState,
  Select,
  useToast,
} from '@jd/ui';
import { useAdminAuth } from '@/lib/auth-context';
import {
  LEAD_STAGE_LABELS,
  SOURCE_LABELS,
  type AdminEnquiryDto,
  type CrmLeadReportDto,
} from '@/lib/crm-types';

const ACTIVE_PIPELINE_STAGES: LeadStage[] = [
  'new',
  'contacted',
  'qualified',
  'converted',
  'disqualified',
];

export default function LeadPipelinePage() {
  const { hasPermission } = useAdminAuth();
  const { pushToast } = useToast();
  const canWrite = hasPermission(PERMISSIONS.ENQUIRIES_WRITE);

  const [enquiries, setEnquiries] = useState<AdminEnquiryDto[]>([]);
  const [reports, setReports] = useState<CrmLeadReportDto | null>(null);
  const [config, setConfig] = useState<CrmConfigData | null>(null);
  const [selectedStage, setSelectedStage] = useState<LeadStage | 'all'>('all');
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const api = createApiClient();
      const [enqRes, rep, cfg] = await Promise.all([
        api.requestPaginated<AdminEnquiryDto[]>('/admin/crm/enquiries?limit=100', {
          cache: 'no-store',
        }),
        api.request<CrmLeadReportDto>('/admin/crm/leads/reports', { cache: 'no-store' }),
        api.request<CrmConfigData>('/admin/crm/config', { cache: 'no-store' }),
      ]);
      setEnquiries(enqRes.data.filter((e) => e.status !== 'archived'));
      setReports(rep);
      setConfig(cfg);
    } catch (err) {
      pushToast({
        title: 'Failed to load lead pipeline',
        message: err instanceof ApiClientError ? err.message : 'Unable to fetch lead data',
        tone: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [pushToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleStageChange(enquiryId: string, leadStage: LeadStage) {
    setUpdatingId(enquiryId);
    try {
      const api = createApiClient();
      const updated = await api.request<AdminEnquiryDto>(`/admin/crm/enquiries/${enquiryId}`, {
        method: 'PATCH',
        body: JSON.stringify({ leadStage }),
      });
      setEnquiries((prev) => prev.map((e) => (e.id === enquiryId ? updated : e)));
      pushToast({
        title: 'Lead Stage Updated',
        message: `${updated.referenceCode} moved to ${LEAD_STAGE_LABELS[leadStage]}`,
        tone: 'success',
      });
      const rep = await api.request<CrmLeadReportDto>('/admin/crm/leads/reports');
      setReports(rep);
    } catch (err) {
      pushToast({
        title: 'Stage update failed',
        message: err instanceof ApiClientError ? err.message : 'Unable to update stage',
        tone: 'error',
      });
    } finally {
      setUpdatingId(null);
    }
  }

  const stageCounts = ACTIVE_PIPELINE_STAGES.map((st) => ({
    stage: st,
    label: LEAD_STAGE_LABELS[st],
    items: enquiries.filter((e) => e.leadStage === st),
  }));

  const visibleEnquiries =
    selectedStage === 'all'
      ? enquiries
      : enquiries.filter((e) => e.leadStage === selectedStage);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <div className="flex items-center gap-2">
            <TrendingUp className="h-6 w-6 text-jd-blue" />
            <h1 className="text-2xl font-bold text-jd-navy">
              Lead Qualification Pipeline &amp; Reports
            </h1>
          </div>
          <p className="mt-1 text-sm text-jd-ink/75">
            Track lead qualification scores (threshold:{' '}
            <strong>{config?.scoringCriteria.qualifiedThreshold ?? 60}/100</strong>), advance pipeline
            stages, convert leads into buyers, and review channel &amp; staff conversion metrics.
          </p>
        </div>

        <Link href="/crm/settings">
          <Button variant="outline" size="sm">
            <Settings2 className="h-4 w-4" />
            <span>Configure Scoring Rules</span>
          </Button>
        </Link>
      </div>

      {loading && enquiries.length === 0 ? (
        <LoadingState label="Loading lead pipeline..." />
      ) : (
        <>
          {/* Pipeline Stage Summary Ribbon */}
          <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {stageCounts.map((col) => {
              const active = selectedStage === col.stage;
              return (
                <button
                  key={col.stage}
                  type="button"
                  onClick={() =>
                    setSelectedStage((prev) => (prev === col.stage ? 'all' : col.stage))
                  }
                  className={`rounded-lg border p-3 text-left transition-colors ${
                    active
                      ? 'border-jd-blue bg-jd-blue/5 ring-1 ring-jd-blue'
                      : 'border-slate-200 bg-white hover:border-jd-blue/40'
                  }`}
                >
                  <p className="text-xs font-semibold text-jd-ink/75">{col.label}</p>
                  <p className="mt-1 text-2xl font-bold text-jd-navy">{col.items.length}</p>
                </button>
              );
            })}
          </div>

          {selectedStage !== 'all' ? (
            <div className="flex items-center justify-between rounded-md bg-jd-bg px-4 py-2 text-xs">
              <span>
                Filtering pipeline by stage:{' '}
                <strong className="text-jd-navy">{LEAD_STAGE_LABELS[selectedStage]}</strong>
              </span>
              <button
                type="button"
                onClick={() => setSelectedStage('all')}
                className="font-semibold text-jd-blue hover:underline"
              >
                Show All Stages
              </button>
            </div>
          ) : null}

          {/* Lead List Table */}
          <Card>
            <CardHeader className="flex items-center justify-between">
              <span className="font-bold text-jd-navy">
                Leads Queue ({visibleEnquiries.length})
              </span>
              <Link
                href="/crm/enquiries"
                className="inline-flex items-center gap-1 text-xs font-semibold text-jd-blue hover:underline"
              >
                Full Enquiries View <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </CardHeader>
            {visibleEnquiries.length === 0 ? (
              <CardContent>
                <EmptyState
                  title="No leads in selected stage"
                  description="Clear stage filter or log a new enquiry."
                />
              </CardContent>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[820px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-jd-bg/60 text-xs font-bold text-jd-navy uppercase">
                      <th className="px-4 py-3">Lead / Ref</th>
                      <th className="px-4 py-3">Commodity &amp; Market</th>
                      <th className="px-4 py-3">Lead Score</th>
                      <th className="px-4 py-3">Stage</th>
                      <th className="px-4 py-3">Buyer Link</th>
                      <th className="px-4 py-3 text-right">Workflow</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {visibleEnquiries.map((lead) => (
                      <tr key={lead.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 align-top">
                          <Link
                            href={`/crm/enquiries/${lead.id}`}
                            className="font-mono text-xs font-bold text-jd-blue hover:underline"
                          >
                            {lead.referenceCode}
                          </Link>
                          <p className="mt-0.5 font-semibold text-jd-navy">{lead.companyName}</p>
                          <p className="text-xs text-jd-ink/70">
                            {lead.contactName} &bull; {SOURCE_LABELS[lead.source] ?? lead.source}
                          </p>
                        </td>
                        <td className="px-4 py-3 align-top">
                          <p className="font-medium text-jd-navy">{lead.productInterest}</p>
                          <p className="text-xs text-jd-ink/70">
                            {lead.country}
                            {lead.quantity ? ` • ${lead.quantity}` : ''}
                          </p>
                        </td>
                        <td className="px-4 py-3 align-top">
                          <div className="inline-flex items-center gap-1 rounded border border-jd-gold/40 bg-jd-gold/10 px-2 py-0.5 text-xs font-bold text-jd-navy">
                            <Sparkles className="h-3 w-3 text-jd-gold" />
                            <span>{lead.leadScore}/100</span>
                          </div>
                        </td>
                        <td className="px-4 py-3 align-top">
                          {canWrite ? (
                            <Select
                              aria-label={`Stage for ${lead.referenceCode}`}
                              value={lead.leadStage}
                              disabled={updatingId === lead.id}
                              onChange={(e) =>
                                handleStageChange(lead.id, e.target.value as LeadStage)
                              }
                              className="h-8 w-40 text-xs"
                            >
                              {LEAD_STAGES.map((st) => (
                                <option key={st} value={st}>
                                  {LEAD_STAGE_LABELS[st]}
                                </option>
                              ))}
                            </Select>
                          ) : (
                            <Badge tone="blue">{LEAD_STAGE_LABELS[lead.leadStage]}</Badge>
                          )}
                        </td>
                        <td className="px-4 py-3 align-top text-xs">
                          {lead.buyer ? (
                            <Link
                              href={`/crm/buyers/${lead.buyer.id}`}
                              className="font-semibold text-emerald-700 hover:underline"
                            >
                              {lead.buyer.companyName}
                            </Link>
                          ) : (
                            <span className="text-jd-ink/60">Not converted yet</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right align-top">
                          <Link href={`/crm/enquiries/${lead.id}`}>
                            <Button size="sm" variant="outline">
                              <ExternalLink className="h-3.5 w-3.5" />
                              <span>Manage / Convert</span>
                            </Button>
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          {/* Lead Source & Staff Performance Reports */}
          {reports ? (
            <div className="grid gap-6 lg:grid-cols-2">
              <Card>
                <CardHeader>
                  <span className="font-bold text-jd-navy">Lead Source Performance</span>
                </CardHeader>
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-jd-bg/60 font-bold text-jd-navy uppercase">
                        <th className="px-4 py-2.5">Source</th>
                        <th className="px-4 py-2.5">Total</th>
                        <th className="px-4 py-2.5">Qualified</th>
                        <th className="px-4 py-2.5">Converted</th>
                        <th className="px-4 py-2.5">Avg Score</th>
                        <th className="px-4 py-2.5">Conv %</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {reports.sourcePerformance.map((row) => (
                        <tr key={row.source}>
                          <td className="px-4 py-2.5 font-semibold text-jd-navy">
                            {SOURCE_LABELS[row.source as keyof typeof SOURCE_LABELS] ?? row.source}
                          </td>
                          <td className="px-4 py-2.5">{row.total}</td>
                          <td className="px-4 py-2.5">{row.qualified}</td>
                          <td className="px-4 py-2.5 font-semibold text-emerald-700">
                            {row.converted}
                          </td>
                          <td className="px-4 py-2.5">{row.avgScore}</td>
                          <td className="px-4 py-2.5">{row.conversionRatePercent}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>

              <Card>
                <CardHeader>
                  <span className="font-bold text-jd-navy">Staff Assignment Performance</span>
                </CardHeader>
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-jd-bg/60 font-bold text-jd-navy uppercase">
                        <th className="px-4 py-2.5">Trade Specialist</th>
                        <th className="px-4 py-2.5">Assigned</th>
                        <th className="px-4 py-2.5">Qualified</th>
                        <th className="px-4 py-2.5">Converted</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {reports.staffPerformance.map((row) => (
                        <tr key={row.staffName}>
                          <td className="px-4 py-2.5 font-semibold text-jd-navy">
                            {row.staffName}
                          </td>
                          <td className="px-4 py-2.5">{row.assignedCount}</td>
                          <td className="px-4 py-2.5">{row.qualifiedCount}</td>
                          <td className="px-4 py-2.5 font-semibold text-emerald-700">
                            {row.convertedCount}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
