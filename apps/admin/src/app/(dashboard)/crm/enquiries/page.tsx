'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  CalendarClock,
  Download,
  ExternalLink,
  Inbox,
  Plus,
  Search,
  Sparkles,
} from 'lucide-react';
import { createApiClient, ApiClientError } from '@jd/api-client';
import {
  ENQUIRY_PRIORITIES,
  ENQUIRY_SOURCES,
  ENQUIRY_STATUSES,
  INCOTERMS,
  LEAD_STAGES,
  PERMISSIONS,
  type CrmConfigData,
  type EnquiryPriority,
  type EnquirySource,
  type EnquiryStatus,
  type IncotermCode,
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
import {
  downloadAdminCrmFile,
  ENQUIRY_STATUS_LABELS,
  ENQUIRY_STATUS_TONES,
  formatDateShort,
  LEAD_STAGE_LABELS,
  PRIORITY_TONES,
  SOURCE_LABELS,
  type AdminEnquiryDto,
  type CrmStaffMemberDto,
} from '@/lib/crm-types';

export default function EnquiriesManagementPage() {
  const { hasPermission } = useAdminAuth();
  const { pushToast } = useToast();

  const canWrite = hasPermission(PERMISSIONS.ENQUIRIES_WRITE);
  const canExport = hasPermission(PERMISSIONS.CRM_EXPORT);
  const canAssign = hasPermission(PERMISSIONS.ENQUIRIES_ASSIGN);

  const [enquiries, setEnquiries] = useState<AdminEnquiryDto[]>([]);
  const [config, setConfig] = useState<CrmConfigData | null>(null);
  const [staff, setStaff] = useState<CrmStaffMemberDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState<'csv' | 'xlsx' | null>(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [sourceFilter, setSourceFilter] = useState('all');
  const [leadStageFilter, setLeadStageFilter] = useState('all');
  const [followUpFilter, setFollowUpFilter] = useState('all');
  const [countryFilter, setCountryFilter] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newForm, setNewForm] = useState({
    type: 'rfq' as 'general' | 'rfq',
    source: 'manual_admin' as EnquirySource,
    priority: 'medium' as EnquiryPriority,
    status: 'new' as EnquiryStatus,
    companyName: '',
    contactName: '',
    email: '',
    phone: '',
    country: '',
    productInterest: '1121 Steam Basmati Rice',
    quantity: '25 MT',
    packagingRequirement: '25 kg PP Woven Bags',
    preferredIncoterm: 'CIF' as IncotermCode,
    destinationPort: '',
    assignedTo: '',
    message: '',
  });

  const buildFilterQs = useCallback(
    (includePage = true) => {
      const qs = new URLSearchParams();
      if (includePage) {
        qs.set('page', String(page));
        qs.set('limit', '20');
      }
      if (statusFilter !== 'all') qs.set('status', statusFilter);
      if (priorityFilter !== 'all') qs.set('priority', priorityFilter);
      if (sourceFilter !== 'all') qs.set('source', sourceFilter);
      if (leadStageFilter !== 'all') qs.set('leadStage', leadStageFilter);
      if (followUpFilter !== 'all') qs.set('followUpFilter', followUpFilter);
      if (countryFilter.trim()) qs.set('country', countryFilter.trim());
      if (search.trim()) qs.set('search', search.trim());
      return qs;
    },
    [
      countryFilter,
      followUpFilter,
      leadStageFilter,
      page,
      priorityFilter,
      search,
      sourceFilter,
      statusFilter,
    ],
  );

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const api = createApiClient();
      const qs = buildFilterQs(true);
      const [enqRes, cfg, staffList] = await Promise.all([
        api.requestPaginated<AdminEnquiryDto[]>(`/admin/crm/enquiries?${qs.toString()}`, {
          cache: 'no-store',
        }),
        api.request<CrmConfigData>('/admin/crm/config'),
        api.request<CrmStaffMemberDto[]>('/admin/crm/staff'),
      ]);
      setEnquiries(enqRes.data);
      const meta = (enqRes.meta ?? {}) as { totalPages?: number; total?: number };
      setTotalPages(meta.totalPages ?? 1);
      setTotalCount(meta.total ?? enqRes.data.length);
      setConfig(cfg);
      setStaff(staffList);
    } catch (err) {
      pushToast({
        title: 'Failed to load enquiries',
        message: err instanceof ApiClientError ? err.message : 'Unable to fetch CRM enquiries',
        tone: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [buildFilterQs, pushToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  function getStatusLabel(status: EnquiryStatus): string {
    const custom = config?.enquiryStatuses.find((s) => s.key === status);
    return custom?.label ?? ENQUIRY_STATUS_LABELS[status] ?? status;
  }

  function getStatusTone(status: EnquiryStatus) {
    const custom = config?.enquiryStatuses.find((s) => s.key === status);
    return custom?.tone ?? ENQUIRY_STATUS_TONES[status] ?? 'neutral';
  }

  async function handleCreateEnquiry(e: FormEvent) {
    e.preventDefault();
    setCreating(true);
    try {
      const api = createApiClient();
      const created = await api.request<AdminEnquiryDto>('/admin/crm/enquiries', {
        method: 'POST',
        body: JSON.stringify({
          ...newForm,
          quantity: newForm.quantity.trim() || undefined,
          packagingRequirement: newForm.packagingRequirement.trim() || undefined,
          destinationPort: newForm.destinationPort.trim() || undefined,
          assignedTo: newForm.assignedTo || null,
        }),
      });
      pushToast({
        title: 'Enquiry Created',
        message: `${created.referenceCode} saved for ${created.companyName}`,
        tone: 'success',
      });
      setCreateOpen(false);
      setNewForm({
        type: 'rfq',
        source: 'manual_admin',
        priority: 'medium',
        status: 'new',
        companyName: '',
        contactName: '',
        email: '',
        phone: '',
        country: '',
        productInterest: '1121 Steam Basmati Rice',
        quantity: '25 MT',
        packagingRequirement: '25 kg PP Woven Bags',
        preferredIncoterm: 'CIF',
        destinationPort: '',
        assignedTo: '',
        message: '',
      });
      await loadData();
    } catch (err) {
      pushToast({
        title: 'Failed to create enquiry',
        message: err instanceof ApiClientError ? err.message : 'Check required fields',
        tone: 'error',
      });
    } finally {
      setCreating(false);
    }
  }

  async function handleExport(format: 'csv' | 'xlsx') {
    setExporting(format);
    try {
      const qs = buildFilterQs(false);
      qs.set('format', format);
      await downloadAdminCrmFile(
        `/admin/crm/enquiries/export?${qs.toString()}`,
        `jd-enquiries.${format}`,
      );
      pushToast({
        title: 'Export Ready',
        message: `Downloaded enquiry export (.${format})`,
        tone: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'Export Failed',
        message: err instanceof Error ? err.message : 'Unable to export enquiries',
        tone: 'error',
      });
    } finally {
      setExporting(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <div className="flex items-center gap-2">
            <Inbox className="h-6 w-6 text-jd-blue" />
            <h1 className="text-2xl font-bold text-jd-navy">Enquiry Management</h1>
            <Badge tone="navy">{totalCount} Records</Badge>
          </div>
          <p className="mt-1 text-sm text-jd-ink/75">
            Track product, RFQ, and general trade enquiries (`JDE-ENQ-...`), assign staff,
            manage follow-ups, score leads, and export CRM data.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canExport ? (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={exporting !== null}
                onClick={() => handleExport('csv')}
              >
                <Download className="h-3.5 w-3.5" />
                <span>{exporting === 'csv' ? 'Exporting CSV...' : 'Export CSV'}</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={exporting !== null}
                onClick={() => handleExport('xlsx')}
              >
                <Download className="h-3.5 w-3.5" />
                <span>{exporting === 'xlsx' ? 'Exporting Excel...' : 'Export Excel (.xlsx)'}</span>
              </Button>
            </>
          ) : null}

          {canWrite ? (
            <Button type="button" size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" />
              <span>Log Manual Enquiry</span>
            </Button>
          ) : null}
        </div>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="grid gap-3 p-4 md:grid-cols-3 lg:grid-cols-6">
          <div className="relative md:col-span-2">
            <Search className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-slate-400" />
            <Input
              aria-label="Search enquiries"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search ref ID, company, contact, email, product..."
              className="pl-9"
            />
          </div>

          <Select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">All Statuses</option>
            {ENQUIRY_STATUSES.map((s) => (
              <option key={s} value={s}>
                {getStatusLabel(s)}
              </option>
            ))}
          </Select>

          <Select
            aria-label="Filter by priority"
            value={priorityFilter}
            onChange={(e) => {
              setPriorityFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">All Priorities</option>
            {ENQUIRY_PRIORITIES.map((p) => (
              <option key={p} value={p}>
                Priority: {p.toUpperCase()}
              </option>
            ))}
          </Select>

          <Select
            aria-label="Filter by source"
            value={sourceFilter}
            onChange={(e) => {
              setSourceFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">All Sources</option>
            {ENQUIRY_SOURCES.map((src) => (
              <option key={src} value={src}>
                {SOURCE_LABELS[src] ?? src}
              </option>
            ))}
          </Select>

          <Select
            aria-label="Filter by follow-up"
            value={followUpFilter}
            onChange={(e) => {
              setFollowUpFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">All Follow-Ups</option>
            <option value="pending">Pending Follow-Up</option>
            <option value="overdue">Overdue Follow-Up</option>
            <option value="completed">Completed Follow-Up</option>
          </Select>

          <Select
            aria-label="Filter by lead stage"
            value={leadStageFilter}
            onChange={(e) => {
              setLeadStageFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">All Lead Stages</option>
            {LEAD_STAGES.map((st) => (
              <option key={st} value={st}>
                Stage: {LEAD_STAGE_LABELS[st] ?? st}
              </option>
            ))}
          </Select>

          <Input
            aria-label="Filter by destination country"
            value={countryFilter}
            onChange={(e) => {
              setCountryFilter(e.target.value);
              setPage(1);
            }}
            placeholder="Country filter (e.g. UAE)"
          />
        </CardContent>
      </Card>

      {/* Enquiry List */}
      {loading && enquiries.length === 0 ? (
        <LoadingState label="Loading enquiries from MongoDB..." />
      ) : enquiries.length === 0 ? (
        <EmptyState
          title="No matching enquiries"
          description="Try clearing search filters or log a manual buyer enquiry."
        />
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-jd-bg/60 text-xs font-bold text-jd-navy uppercase">
                  <th className="px-4 py-3">Reference</th>
                  <th className="px-4 py-3">Buyer &amp; Country</th>
                  <th className="px-4 py-3">Commodity &amp; Volume</th>
                  <th className="px-4 py-3">Lead Score</th>
                  <th className="px-4 py-3">Status &amp; Priority</th>
                  <th className="px-4 py-3">Assigned / Follow-Up</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {enquiries.map((enq) => (
                  <tr key={enq.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3.5 align-top">
                      <Link
                        href={`/crm/enquiries/${enq.id}`}
                        className="font-mono text-xs font-bold text-jd-blue hover:underline"
                      >
                        {enq.referenceCode}
                      </Link>
                      <p className="mt-1 text-[11px] text-jd-ink/65">
                        {SOURCE_LABELS[enq.source] ?? enq.source}
                      </p>
                      <p className="text-[11px] text-jd-ink/55">
                        {formatDateShort(enq.createdAt)}
                      </p>
                    </td>

                    <td className="px-4 py-3.5 align-top">
                      <p className="font-semibold text-jd-navy">{enq.companyName}</p>
                      <p className="text-xs text-jd-ink/80">
                        {enq.contactName} &bull; {enq.country}
                      </p>
                      <p className="text-xs text-jd-ink/60">{enq.email}</p>
                      {enq.buyer ? (
                        <Badge tone="success" className="mt-1 text-[10px]">
                          Linked Buyer: {enq.buyer.companyName}
                        </Badge>
                      ) : enq.potentialDuplicateBuyers.length > 0 ? (
                        <Badge tone="warning" className="mt-1 text-[10px]">
                          {enq.potentialDuplicateBuyers.length} Buyer Match(es)
                        </Badge>
                      ) : null}
                    </td>

                    <td className="px-4 py-3.5 align-top">
                      <p className="font-medium text-jd-navy">{enq.productInterest}</p>
                      <p className="text-xs text-jd-ink/75">
                        {[enq.quantity, enq.packagingRequirement].filter(Boolean).join(' • ') ||
                          'Details inside'}
                      </p>
                      {enq.destinationPort || enq.preferredIncoterm ? (
                        <p className="text-xs text-jd-ink/60">
                          {[enq.preferredIncoterm, enq.destinationPort].filter(Boolean).join(' — ')}
                        </p>
                      ) : null}
                    </td>

                    <td className="px-4 py-3.5 align-top">
                      <div className="inline-flex items-center gap-1 rounded-md border border-jd-gold/40 bg-jd-gold/10 px-2 py-1 text-xs font-bold text-jd-navy">
                        <Sparkles className="h-3 w-3 text-jd-gold" />
                        <span>{enq.leadScore}/100</span>
                      </div>
                      <p className="mt-1 text-[11px] text-jd-ink/70">
                        {LEAD_STAGE_LABELS[enq.leadStage] ?? enq.leadStage}
                      </p>
                    </td>

                    <td className="space-y-1 px-4 py-3.5 align-top">
                      <div>
                        <Badge tone={getStatusTone(enq.status)}>
                          {getStatusLabel(enq.status)}
                        </Badge>
                      </div>
                      <div>
                        <Badge tone={PRIORITY_TONES[enq.priority]} className="text-[10px]">
                          {enq.priority.toUpperCase()}
                        </Badge>
                      </div>
                    </td>

                    <td className="px-4 py-3.5 align-top text-xs">
                      <p className="font-medium text-jd-navy">
                        {enq.assignedTo ? enq.assignedTo.fullName : 'Unassigned'}
                      </p>
                      {enq.followUpAt ? (
                        <p className="mt-1 flex items-center gap-1 text-amber-800">
                          <CalendarClock className="h-3 w-3" />
                          <span>
                            {formatDateShort(enq.followUpAt)}
                            {enq.followUpCompletedAt ? ' (Done)' : ''}
                          </span>
                        </p>
                      ) : null}
                    </td>

                    <td className="px-4 py-3.5 text-right align-top">
                      <Link href={`/crm/enquiries/${enq.id}`}>
                        <Button size="sm" variant="outline">
                          <ExternalLink className="h-3.5 w-3.5" />
                          <span>Open</span>
                        </Button>
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {totalPages > 1 ? (
            <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs text-jd-ink/75">
              <span>
                Page {page} of {totalPages}
              </span>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  Next
                </Button>
              </div>
            </div>
          ) : null}
        </Card>
      )}

      {/* Manual Create Enquiry Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Log Manual Trade Enquiry"
        description="Record enquiries received by phone, WhatsApp, email, or trade exhibition into MongoDB CRM."
        className="max-w-3xl"
      >
        <form onSubmit={handleCreateEnquiry} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <FormField id="new-type" label="Enquiry Type">
              <Select
                id="new-type"
                value={newForm.type}
                onChange={(e) =>
                  setNewForm((f) => ({ ...f, type: e.target.value as 'general' | 'rfq' }))
                }
              >
                <option value="rfq">RFQ / Commercial</option>
                <option value="general">General Enquiry</option>
              </Select>
            </FormField>

            <FormField id="new-source" label="Source Channel">
              <Select
                id="new-source"
                value={newForm.source}
                onChange={(e) =>
                  setNewForm((f) => ({ ...f, source: e.target.value as EnquirySource }))
                }
              >
                {ENQUIRY_SOURCES.map((s) => (
                  <option key={s} value={s}>
                    {SOURCE_LABELS[s] ?? s}
                  </option>
                ))}
              </Select>
            </FormField>

            <FormField id="new-priority" label="Priority">
              <Select
                id="new-priority"
                value={newForm.priority}
                onChange={(e) =>
                  setNewForm((f) => ({ ...f, priority: e.target.value as EnquiryPriority }))
                }
              >
                {ENQUIRY_PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {p.toUpperCase()}
                  </option>
                ))}
              </Select>
            </FormField>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <FormField id="new-company" label="Company Name" required>
              <Input
                id="new-company"
                required
                value={newForm.companyName}
                onChange={(e) => setNewForm((f) => ({ ...f, companyName: e.target.value }))}
                placeholder="Buyer Company LLC"
              />
            </FormField>
            <FormField id="new-contact" label="Contact Person" required>
              <Input
                id="new-contact"
                required
                value={newForm.contactName}
                onChange={(e) => setNewForm((f) => ({ ...f, contactName: e.target.value }))}
                placeholder="Full Name"
              />
            </FormField>
            <FormField id="new-email" label="Email" required>
              <Input
                id="new-email"
                type="email"
                required
                value={newForm.email}
                onChange={(e) => setNewForm((f) => ({ ...f, email: e.target.value }))}
                placeholder="buyer@company.com"
              />
            </FormField>
            <FormField id="new-phone" label="Phone / WhatsApp" required>
              <Input
                id="new-phone"
                required
                value={newForm.phone}
                onChange={(e) => setNewForm((f) => ({ ...f, phone: e.target.value }))}
                placeholder="+971 50 000 0000"
              />
            </FormField>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <FormField id="new-country" label="Destination Country" required>
              <Input
                id="new-country"
                required
                value={newForm.country}
                onChange={(e) => setNewForm((f) => ({ ...f, country: e.target.value }))}
                placeholder="UAE"
              />
            </FormField>
            <FormField id="new-product" label="Commodity Interest" required>
              <Input
                id="new-product"
                required
                value={newForm.productInterest}
                onChange={(e) => setNewForm((f) => ({ ...f, productInterest: e.target.value }))}
              />
            </FormField>
            <FormField id="new-qty" label="Estimated Quantity">
              <Input
                id="new-qty"
                value={newForm.quantity}
                onChange={(e) => setNewForm((f) => ({ ...f, quantity: e.target.value }))}
              />
            </FormField>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <FormField id="new-pack" label="Packaging Requirement">
              <Input
                id="new-pack"
                value={newForm.packagingRequirement}
                onChange={(e) =>
                  setNewForm((f) => ({ ...f, packagingRequirement: e.target.value }))
                }
              />
            </FormField>
            <FormField id="new-incoterm" label="Preferred Incoterm">
              <Select
                id="new-incoterm"
                value={newForm.preferredIncoterm}
                onChange={(e) =>
                  setNewForm((f) => ({
                    ...f,
                    preferredIncoterm: e.target.value as IncotermCode,
                  }))
                }
              >
                {INCOTERMS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField id="new-port" label="Destination Port">
              <Input
                id="new-port"
                value={newForm.destinationPort}
                onChange={(e) => setNewForm((f) => ({ ...f, destinationPort: e.target.value }))}
                placeholder="Jebel Ali"
              />
            </FormField>
          </div>

          {canAssign && staff.length > 0 ? (
            <FormField id="new-assign" label="Assign Staff Member (Optional)">
              <Select
                id="new-assign"
                value={newForm.assignedTo}
                onChange={(e) => setNewForm((f) => ({ ...f, assignedTo: e.target.value }))}
              >
                <option value="">Leave Unassigned</option>
                {staff.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.fullName} ({m.roleDisplayName})
                  </option>
                ))}
              </Select>
            </FormField>
          ) : null}

          <FormField id="new-message" label="Requirement & Trade Details" required>
            <Textarea
              id="new-message"
              required
              value={newForm.message}
              onChange={(e) => setNewForm((f) => ({ ...f, message: e.target.value }))}
              placeholder="Grade tolerances, shipping timeline, inspection notes..."
            />
          </FormField>

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={creating}>
              {creating ? 'Saving...' : 'Create Enquiry'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
