'use client';

import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  AlertTriangle,
  Archive,
  ArrowLeft,
  Bell,
  Building2,
  CalendarClock,
  CheckCircle2,
  Download,
  FileText,
  MessageSquarePlus,
  Paperclip,
  Save,
  Sparkles,
  Trash2,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { createApiClient, ApiClientError } from '@jd/api-client';
import {
  BUYER_CLASSIFICATIONS,
  ENQUIRY_PRIORITIES,
  ENQUIRY_STATUSES,
  INCOTERMS,
  LEAD_STAGES,
  PERMISSIONS,
  type BuyerClassification,
  type CrmConfigData,
  type EnquiryPriority,
  type EnquiryStatus,
  type IncotermCode,
  type LeadStage,
} from '@jd/shared';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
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
  CLASSIFICATION_LABELS,
  downloadAdminCrmFile,
  ENQUIRY_STATUS_LABELS,
  ENQUIRY_STATUS_TONES,
  formatDateTime,
  LEAD_STAGE_LABELS,
  PRIORITY_TONES,
  SOURCE_LABELS,
  toDatetimeLocalValue,
  type AdminBuyerDto,
  type AdminEnquiryDetailDto,
  type CrmStaffMemberDto,
} from '@/lib/crm-types';
import { CrmTimelineView } from '@/components/crm/CrmTimelineView';

export default function EnquiryDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { hasPermission } = useAdminAuth();
  const { pushToast } = useToast();

  const enquiryId = String(params.id);
  const canWrite = hasPermission(PERMISSIONS.ENQUIRIES_WRITE);
  const canAssign = hasPermission(PERMISSIONS.ENQUIRIES_ASSIGN);
  const canDelete = hasPermission(PERMISSIONS.ENQUIRIES_DELETE);
  const canWriteBuyers = hasPermission(PERMISSIONS.BUYERS_WRITE);
  const canWriteRfqs = hasPermission(PERMISSIONS.RFQS_WRITE);

  const [detail, setDetail] = useState<AdminEnquiryDetailDto | null>(null);
  const [config, setConfig] = useState<CrmConfigData | null>(null);
  const [staff, setStaff] = useState<CrmStaffMemberDto[]>([]);
  const [buyersList, setBuyersList] = useState<AdminBuyerDto[]>([]);
  const [loading, setLoading] = useState(true);

  const [editForm, setEditForm] = useState({
    status: 'new' as EnquiryStatus,
    priority: 'medium' as EnquiryPriority,
    leadStage: 'new' as LeadStage,
    productInterest: '',
    quantity: '',
    packagingRequirement: '',
    preferredIncoterm: 'CIF' as IncotermCode,
    destinationPort: '',
    lostReason: '',
    message: '',
  });
  const [savingMain, setSavingMain] = useState(false);

  const [assigneeId, setAssigneeId] = useState('');
  const [assignNote, setAssignNote] = useState('');
  const [assigning, setAssigning] = useState(false);

  const [followUpAtLocal, setFollowUpAtLocal] = useState('');
  const [followUpNote, setFollowUpNote] = useState('');
  const [savingFollowUp, setSavingFollowUp] = useState(false);

  const [noteInput, setNoteInput] = useState('');
  const [addingNote, setAddingNote] = useState(false);

  const [uploadingAttachment, setUploadingAttachment] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [convertOpen, setConvertOpen] = useState(false);
  const [convertMode, setConvertMode] = useState<'create_new' | 'link_existing'>('create_new');
  const [existingBuyerId, setExistingBuyerId] = useState('');
  const [convertClassification, setConvertClassification] =
    useState<BuyerClassification>('importer');
  const [duplicateWarning, setDuplicateWarning] = useState<{
    message: string;
    candidates: Array<{ id: string; label: string }>;
  } | null>(null);
  const [converting, setConverting] = useState(false);
  const [convertingRfq, setConvertingRfq] = useState(false);

  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const hydrateState = useCallback((d: AdminEnquiryDetailDto) => {
    setDetail(d);
    setEditForm({
      status: d.status,
      priority: d.priority,
      leadStage: d.leadStage,
      productInterest: d.productInterest,
      quantity: d.quantity ?? '',
      packagingRequirement: d.packagingRequirement ?? '',
      preferredIncoterm: d.preferredIncoterm ?? 'CIF',
      destinationPort: d.destinationPort ?? '',
      lostReason: d.lostReason ?? '',
      message: d.message,
    });
    setAssigneeId(d.assignedTo?.id ?? '');
    setFollowUpAtLocal(toDatetimeLocalValue(d.followUpAt));
    setFollowUpNote(d.followUpNote ?? '');
  }, []);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    try {
      const api = createApiClient();
      const [enq, cfg, staffList] = await Promise.all([
        api.request<AdminEnquiryDetailDto>(`/admin/crm/enquiries/${enquiryId}`, {
          cache: 'no-store',
        }),
        api.request<CrmConfigData>('/admin/crm/config', { cache: 'no-store' }),
        api.request<CrmStaffMemberDto[]>('/admin/crm/staff', { cache: 'no-store' }),
      ]);
      hydrateState(enq);
      setConfig(cfg);
      setStaff(staffList);

      if (hasPermission(PERMISSIONS.BUYERS_READ)) {
        try {
          const buyersRes = await api.requestPaginated<AdminBuyerDto[]>(
            '/admin/crm/buyers?limit=50',
            { cache: 'no-store' },
          );
          setBuyersList(buyersRes.data);
        } catch {
          // ignore if unauthorized
        }
      }
    } catch (err) {
      pushToast({
        title: 'Failed to load enquiry',
        message: err instanceof ApiClientError ? err.message : 'Unable to fetch enquiry details',
        tone: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [enquiryId, hasPermission, hydrateState, pushToast]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const statusOptions = config?.enquiryStatuses
    ? [...config.enquiryStatuses].sort((a, b) => a.sortOrder - b.sortOrder)
    : ENQUIRY_STATUSES.map((key, idx) => ({
        key,
        label: ENQUIRY_STATUS_LABELS[key],
        enabled: true,
        sortOrder: idx,
        tone: ENQUIRY_STATUS_TONES[key],
      }));

  async function handleSaveMain(e: FormEvent) {
    e.preventDefault();
    setSavingMain(true);
    try {
      const api = createApiClient();
      await api.request(`/admin/crm/enquiries/${enquiryId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: editForm.status,
          priority: editForm.priority,
          leadStage: editForm.leadStage,
          productInterest: editForm.productInterest,
          quantity: editForm.quantity.trim() || undefined,
          packagingRequirement: editForm.packagingRequirement.trim() || undefined,
          preferredIncoterm: editForm.preferredIncoterm,
          destinationPort: editForm.destinationPort.trim() || undefined,
          lostReason: editForm.status === 'lost' ? editForm.lostReason.trim() : undefined,
          message: editForm.message,
        }),
      });
      pushToast({
        title: 'Enquiry Saved',
        message: 'Status, stage, and commercial fields saved to MongoDB.',
        tone: 'success',
      });
      await loadDetail();
    } catch (err) {
      pushToast({
        title: 'Save Failed',
        message: err instanceof ApiClientError ? err.message : 'Could not save enquiry updates',
        tone: 'error',
      });
    } finally {
      setSavingMain(false);
    }
  }

  async function handleAssign(e: FormEvent) {
    e.preventDefault();
    setAssigning(true);
    try {
      const api = createApiClient();
      await api.request(`/admin/crm/enquiries/${enquiryId}/assign`, {
        method: 'POST',
        body: JSON.stringify({
          assignedTo: assigneeId || null,
          note: assignNote.trim() || undefined,
        }),
      });
      setAssignNote('');
      pushToast({
        title: 'Assignment Updated',
        message: assigneeId
          ? 'Staff assigned and notification logged.'
          : 'Enquiry marked unassigned.',
        tone: 'success',
      });
      await loadDetail();
    } catch (err) {
      pushToast({
        title: 'Assignment Failed',
        message: err instanceof ApiClientError ? err.message : 'Unable to assign enquiry',
        tone: 'error',
      });
    } finally {
      setAssigning(false);
    }
  }

  async function handleFollowUp(options: {
    markCompleted?: boolean;
    sendReminderEmail?: boolean;
    schedule?: boolean;
  }) {
    setSavingFollowUp(true);
    try {
      const api = createApiClient();
      const body: Record<string, unknown> = {};
      if (options.schedule) {
        if (!followUpAtLocal) {
          pushToast({
            title: 'Select follow-up date & time',
            message: 'Please choose a valid follow-up date and time.',
            tone: 'warning',
          });
          setSavingFollowUp(false);
          return;
        }
        body.followUpAt = new Date(followUpAtLocal).toISOString();
        body.followUpNote = followUpNote.trim() || undefined;
      }
      if (options.markCompleted) {
        body.markCompleted = true;
      }
      if (options.sendReminderEmail) {
        body.sendReminderEmail = true;
      }

      await api.request(`/admin/crm/enquiries/${enquiryId}/follow-up`, {
        method: 'POST',
        body: JSON.stringify(body),
      });
      pushToast({
        title: 'Follow-Up Updated',
        message: options.sendReminderEmail
          ? 'Follow-up reminder notification dispatched.'
          : options.markCompleted
            ? 'Follow-up marked completed.'
            : 'Follow-up schedule saved.',
        tone: 'success',
      });
      await loadDetail();
    } catch (err) {
      pushToast({
        title: 'Follow-up Failed',
        message: err instanceof ApiClientError ? err.message : 'Unable to update follow-up',
        tone: 'error',
      });
    } finally {
      setSavingFollowUp(false);
    }
  }

  async function handleAddNote(e: FormEvent) {
    e.preventDefault();
    if (noteInput.trim().length < 2) return;
    setAddingNote(true);
    try {
      const api = createApiClient();
      await api.request(`/admin/crm/enquiries/${enquiryId}/notes`, {
        method: 'POST',
        body: JSON.stringify({ note: noteInput.trim() }),
      });
      setNoteInput('');
      pushToast({ title: 'Internal Note Added', tone: 'success' });
      await loadDetail();
    } catch (err) {
      pushToast({
        title: 'Note Failed',
        message: err instanceof ApiClientError ? err.message : 'Unable to save note',
        tone: 'error',
      });
    } finally {
      setAddingNote(false);
    }
  }

  async function handleUploadAttachment(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingAttachment(true);
    try {
      const api = createApiClient();
      const body = new FormData();
      body.append('file', file);
      await api.request(`/admin/crm/enquiries/${enquiryId}/attachments`, {
        method: 'POST',
        body,
      });
      pushToast({
        title: 'Attachment Uploaded',
        message: `${file.name} stored securely in private storage.`,
        tone: 'success',
      });
      await loadDetail();
    } catch (err) {
      pushToast({
        title: 'Upload Failed',
        message: err instanceof ApiClientError ? err.message : 'Unable to attach file',
        tone: 'error',
      });
    } finally {
      setUploadingAttachment(false);
      e.target.value = '';
    }
  }

  async function handleConvertLead(overrideOptions?: {
    mode?: 'create_new' | 'link_existing';
    existingBuyerId?: string;
    confirmCreateDespiteMatch?: boolean;
  }) {
    setConverting(true);
    setDuplicateWarning(null);
    const chosenMode = overrideOptions?.mode ?? convertMode;
    const chosenExisting = overrideOptions?.existingBuyerId ?? existingBuyerId;

    try {
      const api = createApiClient();
      const result = await api.request<{ buyer: { id: string; companyName: string } }>(
        `/admin/crm/enquiries/${enquiryId}/convert-to-buyer`,
        {
          method: 'POST',
          body: JSON.stringify({
            mode: chosenMode,
            existingBuyerId: chosenMode === 'link_existing' ? chosenExisting : undefined,
            confirmCreateDespiteMatch: overrideOptions?.confirmCreateDespiteMatch ?? false,
            classification: convertClassification,
          }),
        },
      );
      pushToast({
        title: 'Lead Converted to Buyer',
        message: `Linked with ${result.buyer.companyName}`,
        tone: 'success',
      });
      setConvertOpen(false);
      await loadDetail();
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 409 && err.code === 'POTENTIAL_DUPLICATE_BUYER') {
        setDuplicateWarning({
          message: err.message,
          candidates: (err.details ?? []).map((d) => ({
            id: d.field ?? '',
            label: d.message,
          })),
        });
      } else {
        pushToast({
          title: 'Conversion Failed',
          message: err instanceof ApiClientError ? err.message : 'Unable to convert lead',
          tone: 'error',
        });
      }
    } finally {
      setConverting(false);
    }
  }

  async function handleConvertToRfq() {
    setConvertingRfq(true);
    try {
      const api = createApiClient();
      const rfq = await api.request<{ id: string; rfqNumber: string }>(
        `/admin/rfqs/from-enquiry/${enquiryId}`,
        { method: 'POST', body: '{}' },
      );
      pushToast({
        title: 'Converted to RFQ',
        message: `Created ${rfq.rfqNumber} in RFQ Management.`,
        tone: 'success',
      });
      router.push(`/rfqs/${rfq.id}`);
    } catch (err) {
      pushToast({
        title: 'Convert to RFQ failed',
        message: err instanceof ApiClientError ? err.message : 'Unable to convert enquiry',
        tone: 'error',
      });
    } finally {
      setConvertingRfq(false);
    }
  }

  async function handleArchive() {
    try {
      const api = createApiClient();
      await api.request(`/admin/crm/enquiries/${enquiryId}/archive`, { method: 'POST' });
      pushToast({ title: 'Enquiry Archived', tone: 'success' });
      await loadDetail();
    } catch (err) {
      pushToast({
        title: 'Archive Failed',
        message: err instanceof ApiClientError ? err.message : 'Unable to archive enquiry',
        tone: 'error',
      });
    }
  }

  async function handleDelete() {
    setDeleting(true);
    try {
      const api = createApiClient();
      await api.request(`/admin/crm/enquiries/${enquiryId}`, { method: 'DELETE' });
      pushToast({ title: 'Enquiry Permanently Deleted', tone: 'success' });
      router.push('/crm/enquiries');
    } catch (err) {
      pushToast({
        title: 'Delete Failed',
        message: err instanceof ApiClientError ? err.message : 'Unable to delete enquiry',
        tone: 'error',
      });
    } finally {
      setDeleting(false);
      setConfirmDeleteOpen(false);
    }
  }

  if (loading && !detail) {
    return <LoadingState label="Loading enquiry workspace..." />;
  }

  if (!detail) {
    return (
      <EmptyState
        title="Enquiry not found"
        description="The requested enquiry record does not exist or may have been deleted."
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <Link
            href="/crm/enquiries"
            className="mb-2 inline-flex items-center gap-1.5 text-xs font-semibold text-jd-blue hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Enquiries</span>
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-mono text-2xl font-bold text-jd-navy">{detail.referenceCode}</h1>
            <Badge tone={ENQUIRY_STATUS_TONES[detail.status]}>
              {ENQUIRY_STATUS_LABELS[detail.status]}
            </Badge>
            <Badge tone={PRIORITY_TONES[detail.priority]}>
              {detail.priority.toUpperCase()} PRIORITY
            </Badge>
            <div className="inline-flex items-center gap-1 rounded-full border border-jd-gold/40 bg-jd-gold/10 px-2.5 py-0.5 text-xs font-bold text-jd-navy">
              <Sparkles className="h-3 w-3 text-jd-gold" />
              <span>Lead Score: {detail.leadScore}/100</span>
            </div>
          </div>
          <p className="mt-1 text-sm text-jd-ink/75">
            <strong>{detail.companyName}</strong> &bull; {detail.contactName} ({detail.email},{' '}
            {detail.phone}) &bull; {detail.country}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {detail.buyer ? (
            <>
              <Link href={`/crm/buyers/${detail.buyer.id}`}>
                <Button variant="secondary" size="sm">
                  <Building2 className="h-4 w-4" />
                  <span>View Buyer Profile ({detail.buyer.companyName})</span>
                </Button>
              </Link>
              {canWriteRfqs ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={convertingRfq}
                  onClick={handleConvertToRfq}
                >
                  <FileText className="h-4 w-4" />
                  <span>{convertingRfq ? 'Creating RFQ...' : 'Convert to RFQ'}</span>
                </Button>
              ) : null}
            </>
          ) : canWrite && canWriteBuyers ? (
            <Button
              type="button"
              size="sm"
              onClick={() => {
                setDuplicateWarning(null);
                setConvertMode('create_new');
                if (detail.potentialDuplicateBuyers.length > 0) {
                  setExistingBuyerId(detail.potentialDuplicateBuyers[0]!.id);
                }
                setConvertOpen(true);
              }}
            >
              <UserPlus className="h-4 w-4" />
              <span>Convert to Buyer</span>
            </Button>
          ) : null}

          {canDelete && detail.status !== 'archived' ? (
            <Button type="button" variant="outline" size="sm" onClick={handleArchive}>
              <Archive className="h-4 w-4" />
              <span>Archive</span>
            </Button>
          ) : null}
          {canDelete ? (
            <Button
              type="button"
              variant="danger"
              size="sm"
              onClick={() => setConfirmDeleteOpen(true)}
            >
              <Trash2 className="h-4 w-4" />
              <span>Delete</span>
            </Button>
          ) : null}
        </div>
      </div>

      {/* Duplicate Detection Banner (never auto-merged) */}
      {!detail.buyer && detail.potentialDuplicateBuyers.length > 0 ? (
        <div
          role="status"
          className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
              <div>
                <p className="font-bold">Potential Matching Buyer Profile(s) Detected</p>
                <p className="mt-0.5 text-xs">
                  Duplicate prevention flagged existing buyer record(s). JD Enterprises never
                  merges records automatically—review before converting:
                </p>
                <ul className="mt-2 space-y-1 text-xs">
                  {detail.potentialDuplicateBuyers.map((dup) => (
                    <li key={dup.id}>
                      <Link
                        href={`/crm/buyers/${dup.id}`}
                        className="font-semibold text-jd-blue underline"
                      >
                        {dup.companyName}
                      </Link>{' '}
                      ({dup.primaryEmail}, {dup.country})
                    </li>
                  ))}
                </ul>
              </div>
            </div>
            {canWrite && canWriteBuyers ? (
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setConvertMode('link_existing');
                  setExistingBuyerId(detail.potentialDuplicateBuyers[0]!.id);
                  setConvertOpen(true);
                }}
              >
                Review &amp; Link Buyer
              </Button>
            ) : null}
          </div>
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Left 2 columns: Status/Commercial Editor + Notes + Attachments + Timeline */}
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader className="flex items-center justify-between">
              <span className="font-bold text-jd-navy">Commercial Requirement &amp; Pipeline</span>
              <span className="text-xs text-jd-ink/65">
                Source: {SOURCE_LABELS[detail.source] ?? detail.source} &bull; Created{' '}
                {formatDateTime(detail.createdAt)}
              </span>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSaveMain} className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-3">
                  <FormField id="enq-status" label="Enquiry Status">
                    <Select
                      id="enq-status"
                      disabled={!canWrite}
                      value={editForm.status}
                      onChange={(e) =>
                        setEditForm((f) => ({ ...f, status: e.target.value as EnquiryStatus }))
                      }
                    >
                      {statusOptions.map((s) => (
                        <option
                          key={s.key}
                          value={s.key}
                          disabled={!s.enabled && s.key !== detail.status}
                        >
                          {s.label}
                          {!s.enabled ? ' (Disabled)' : ''}
                        </option>
                      ))}
                    </Select>
                  </FormField>

                  <FormField id="enq-priority" label="Priority">
                    <Select
                      id="enq-priority"
                      disabled={!canWrite}
                      value={editForm.priority}
                      onChange={(e) =>
                        setEditForm((f) => ({ ...f, priority: e.target.value as EnquiryPriority }))
                      }
                    >
                      {ENQUIRY_PRIORITIES.map((p) => (
                        <option key={p} value={p}>
                          {p.toUpperCase()}
                        </option>
                      ))}
                    </Select>
                  </FormField>

                  <FormField id="enq-stage" label="Lead Pipeline Stage">
                    <Select
                      id="enq-stage"
                      disabled={!canWrite}
                      value={editForm.leadStage}
                      onChange={(e) =>
                        setEditForm((f) => ({ ...f, leadStage: e.target.value as LeadStage }))
                      }
                    >
                      {LEAD_STAGES.map((st) => (
                        <option key={st} value={st}>
                          {LEAD_STAGE_LABELS[st]}
                        </option>
                      ))}
                    </Select>
                  </FormField>
                </div>

                {editForm.status === 'lost' ? (
                  <FormField id="enq-lost-reason" label="Lost Reason">
                    <Input
                      id="enq-lost-reason"
                      disabled={!canWrite}
                      value={editForm.lostReason}
                      onChange={(e) => setEditForm((f) => ({ ...f, lostReason: e.target.value }))}
                      placeholder="Price gap, shipment window mismatch, competitor..."
                    />
                  </FormField>
                ) : null}

                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField id="enq-commodity" label="Commodity / Grade">
                    <Input
                      id="enq-commodity"
                      disabled={!canWrite}
                      value={editForm.productInterest}
                      onChange={(e) =>
                        setEditForm((f) => ({ ...f, productInterest: e.target.value }))
                      }
                    />
                  </FormField>
                  <FormField id="enq-quantity" label="Quantity">
                    <Input
                      id="enq-quantity"
                      disabled={!canWrite}
                      value={editForm.quantity}
                      onChange={(e) => setEditForm((f) => ({ ...f, quantity: e.target.value }))}
                    />
                  </FormField>
                  <FormField id="enq-packaging" label="Packaging Requirement">
                    <Input
                      id="enq-packaging"
                      disabled={!canWrite}
                      value={editForm.packagingRequirement}
                      onChange={(e) =>
                        setEditForm((f) => ({ ...f, packagingRequirement: e.target.value }))
                      }
                    />
                  </FormField>
                  <div className="grid grid-cols-2 gap-3">
                    <FormField id="enq-incoterm" label="Incoterm">
                      <Select
                        id="enq-incoterm"
                        disabled={!canWrite}
                        value={editForm.preferredIncoterm}
                        onChange={(e) =>
                          setEditForm((f) => ({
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
                    <FormField id="enq-port" label="Destination Port">
                      <Input
                        id="enq-port"
                        disabled={!canWrite}
                        value={editForm.destinationPort}
                        onChange={(e) =>
                          setEditForm((f) => ({ ...f, destinationPort: e.target.value }))
                        }
                      />
                    </FormField>
                  </div>
                </div>

                <FormField id="enq-message" label="Buyer Requirement Message">
                  <Textarea
                    id="enq-message"
                    disabled={!canWrite}
                    value={editForm.message}
                    onChange={(e) => setEditForm((f) => ({ ...f, message: e.target.value }))}
                  />
                </FormField>

                {canWrite ? (
                  <div className="flex justify-end">
                    <Button type="submit" disabled={savingMain}>
                      <Save className="h-4 w-4" />
                      <span>{savingMain ? 'Saving...' : 'Save Enquiry Updates'}</span>
                    </Button>
                  </div>
                ) : null}
              </form>
            </CardContent>
          </Card>

          {/* Private Enquiry Attachments */}
          <Card>
            <CardHeader className="flex items-center justify-between">
              <span className="flex items-center gap-2 font-bold text-jd-navy">
                <Paperclip className="h-4 w-4 text-jd-blue" />
                Private Enquiry Attachments ({detail.attachments.length})
              </span>
              {canWrite ? (
                <>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xls,.xlsx,.csv,.txt"
                    className="sr-only"
                    onChange={handleUploadAttachment}
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={uploadingAttachment}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <Paperclip className="h-3.5 w-3.5" />
                    <span>{uploadingAttachment ? 'Uploading...' : 'Attach File'}</span>
                  </Button>
                </>
              ) : null}
            </CardHeader>
            <CardContent>
              {detail.attachments.length === 0 ? (
                <p className="text-sm text-jd-ink/65">
                  No documents attached to this enquiry yet.
                </p>
              ) : (
                <ul className="space-y-2">
                  {detail.attachments.map((att, idx) => (
                    <li
                      key={att.documentId ?? `${att.filename}-${idx}`}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 px-3.5 py-2.5 text-sm"
                    >
                      <div className="flex items-center gap-2.5">
                        <FileText className="h-4 w-4 text-jd-blue" />
                        <div>
                          <p className="font-medium text-jd-navy">{att.filename}</p>
                          <p className="text-xs text-jd-ink/65">
                            {att.mimeType} &bull; {(att.sizeBytes / 1024).toFixed(1)} KB
                          </p>
                        </div>
                      </div>
                      {att.documentId ? (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            downloadAdminCrmFile(
                              `/admin/crm/documents/${att.documentId}/download`,
                              att.filename,
                            ).catch((err) =>
                              pushToast({
                                title: 'Download failed',
                                message: err instanceof Error ? err.message : 'Unable to download',
                                tone: 'error',
                              }),
                            )
                          }
                        >
                          <Download className="h-3.5 w-3.5" />
                          <span>Download</span>
                        </Button>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          {/* Internal Notes */}
          <Card>
            <CardHeader>
              <span className="flex items-center gap-2 font-bold text-jd-navy">
                <MessageSquarePlus className="h-4 w-4 text-jd-blue" />
                Internal Team Notes ({detail.internalNotes.length})
              </span>
            </CardHeader>
            <CardContent className="space-y-4">
              {canWrite ? (
                <form onSubmit={handleAddNote} className="space-y-2">
                  <Textarea
                    aria-label="Add internal note"
                    value={noteInput}
                    onChange={(e) => setNoteInput(e.target.value)}
                    placeholder="Internal commercial notes (never visible on public site or buyer portal)..."
                    rows={3}
                  />
                  <div className="flex justify-end">
                    <Button type="submit" size="sm" disabled={addingNote || noteInput.trim().length < 2}>
                      {addingNote ? 'Saving Note...' : 'Add Internal Note'}
                    </Button>
                  </div>
                </form>
              ) : null}

              {detail.internalNotes.length === 0 ? (
                <p className="text-sm text-jd-ink/65">No internal notes recorded yet.</p>
              ) : (
                <ul className="space-y-2.5">
                  {[...detail.internalNotes].reverse().map((n, idx) => (
                    <li
                      key={`${n.createdAt}-${idx}`}
                      className="rounded-md border border-slate-200 bg-jd-bg/50 p-3 text-sm"
                    >
                      <div className="flex items-center justify-between text-xs text-jd-ink/70">
                        <span className="font-semibold text-jd-navy">{n.authorName}</span>
                        <span>{formatDateTime(n.createdAt)}</span>
                      </div>
                      <p className="mt-1 whitespace-pre-wrap text-jd-ink">{n.note}</p>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          {/* Unified CRM Activity Timeline */}
          <Card>
            <CardHeader>
              <span className="font-bold text-jd-navy">
                Unified CRM Activity Timeline ({detail.timeline.length})
              </span>
            </CardHeader>
            <CardContent>
              <CrmTimelineView events={detail.timeline} />
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Staff Assignment, Follow-Up Reminder, Lead Score Breakdown */}
        <div className="space-y-6">
          {/* Staff Assignment */}
          <Card>
            <CardHeader>
              <span className="flex items-center gap-2 font-bold text-jd-navy">
                <UserCheck className="h-4 w-4 text-jd-blue" />
                Staff Assignment
              </span>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleAssign} className="space-y-3">
                <FormField id="assign-staff" label="Assigned Trade Specialist">
                  <Select
                    id="assign-staff"
                    disabled={!canAssign}
                    value={assigneeId}
                    onChange={(e) => setAssigneeId(e.target.value)}
                  >
                    <option value="">Unassigned</option>
                    {staff.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.fullName} ({m.roleDisplayName})
                      </option>
                    ))}
                  </Select>
                </FormField>

                {canAssign ? (
                  <>
                    <FormField id="assign-note" label="Handover Note (Optional)">
                      <Input
                        id="assign-note"
                        value={assignNote}
                        onChange={(e) => setAssignNote(e.target.value)}
                        placeholder="e.g., Prepare CIF Jebel Ali quote"
                      />
                    </FormField>
                    <Button type="submit" size="sm" className="w-full" disabled={assigning}>
                      {assigning ? 'Assigning...' : 'Update Assignment & Notify'}
                    </Button>
                  </>
                ) : (
                  <p className="text-xs text-jd-ink/65">
                    Requires `enquiries:assign` permission to change owner.
                  </p>
                )}
              </form>
            </CardContent>
          </Card>

          {/* Follow-Up Scheduler & Reminder */}
          <Card>
            <CardHeader>
              <span className="flex items-center gap-2 font-bold text-jd-navy">
                <CalendarClock className="h-4 w-4 text-amber-700" />
                Follow-Up &amp; Reminders
              </span>
            </CardHeader>
            <CardContent className="space-y-3">
              {detail.followUpCompletedAt ? (
                <Badge tone="success">
                  Follow-up completed {formatDateTime(detail.followUpCompletedAt)}
                </Badge>
              ) : detail.followUpAt ? (
                <Badge tone="warning">
                  Scheduled: {formatDateTime(detail.followUpAt)}
                </Badge>
              ) : (
                <p className="text-xs text-jd-ink/65">No follow-up date scheduled yet.</p>
              )}

              <FormField id="followup-dt" label="Follow-Up Date & Time">
                <Input
                  id="followup-dt"
                  type="datetime-local"
                  disabled={!canWrite}
                  value={followUpAtLocal}
                  onChange={(e) => setFollowUpAtLocal(e.target.value)}
                />
              </FormField>
              <FormField id="followup-note" label="Reminder Note">
                <Input
                  id="followup-note"
                  disabled={!canWrite}
                  value={followUpNote}
                  onChange={(e) => setFollowUpNote(e.target.value)}
                  placeholder="Call buyer on moisture sample confirmation"
                />
              </FormField>

              {canWrite ? (
                <div className="space-y-2 pt-1">
                  <Button
                    type="button"
                    size="sm"
                    className="w-full"
                    disabled={savingFollowUp}
                    onClick={() => handleFollowUp({ schedule: true })}
                  >
                    Save Follow-Up Schedule
                  </Button>
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={savingFollowUp}
                      onClick={() => handleFollowUp({ sendReminderEmail: true })}
                    >
                      <Bell className="h-3.5 w-3.5" />
                      <span>Remind</span>
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={savingFollowUp}
                      onClick={() => handleFollowUp({ markCompleted: true })}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>Complete</span>
                    </Button>
                  </div>
                </div>
              ) : null}
            </CardContent>
          </Card>

          {/* Lead Scoring Breakdown */}
          <Card>
            <CardHeader className="flex items-center justify-between">
              <span className="flex items-center gap-2 font-bold text-jd-navy">
                <Sparkles className="h-4 w-4 text-jd-gold" />
                Lead Score Breakdown
              </span>
              <Badge tone="gold">{detail.leadScore}/100</Badge>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              {detail.leadScoreBreakdown.length === 0 ? (
                <p className="text-jd-ink/65">No positive scoring signals matched yet.</p>
              ) : (
                detail.leadScoreBreakdown.map((item) => (
                  <div
                    key={item.key}
                    className="flex items-center justify-between rounded border border-slate-100 px-2.5 py-1.5"
                  >
                    <span className="text-jd-ink">{item.label}</span>
                    <span className="font-mono font-bold text-emerald-700">+{item.points}</span>
                  </div>
                ))
              )}
              <p className="pt-1 text-[11px] text-jd-ink/60">
                Qualification threshold: {config?.scoringCriteria.qualifiedThreshold ?? 60} pts
              </p>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Convert to Buyer Modal with Explicit Duplicate Review */}
      <Modal
        open={convertOpen}
        onClose={() => setConvertOpen(false)}
        title="Convert Lead into Buyer Profile"
        description="Create a new buyer record or link to an existing buyer after review. Potential duplicates are never merged automatically."
        className="max-w-2xl"
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => {
                setConvertMode('create_new');
                setDuplicateWarning(null);
              }}
              className={`rounded-md border p-3 text-left text-xs ${
                convertMode === 'create_new'
                  ? 'border-jd-blue bg-jd-blue/5 font-semibold text-jd-navy'
                  : 'border-slate-200 text-jd-ink/80'
              }`}
            >
              Create New Buyer Profile
            </button>
            <button
              type="button"
              onClick={() => {
                setConvertMode('link_existing');
                setDuplicateWarning(null);
              }}
              className={`rounded-md border p-3 text-left text-xs ${
                convertMode === 'link_existing'
                  ? 'border-jd-blue bg-jd-blue/5 font-semibold text-jd-navy'
                  : 'border-slate-200 text-jd-ink/80'
              }`}
            >
              Link to Existing Buyer
            </button>
          </div>

          {convertMode === 'create_new' ? (
            <div className="space-y-3 rounded-md border border-slate-200 bg-slate-50/70 p-4 text-xs">
              <p>
                Company: <strong className="text-jd-navy">{detail.companyName}</strong> ({detail.country})
              </p>
              <p>
                Primary Contact: <strong>{detail.contactName}</strong> &bull; {detail.email}
              </p>
              <FormField id="conv-class" label="Buyer Classification">
                <Select
                  id="conv-class"
                  value={convertClassification}
                  onChange={(e) =>
                    setConvertClassification(e.target.value as BuyerClassification)
                  }
                >
                  {BUYER_CLASSIFICATIONS.map((c) => (
                    <option key={c} value={c}>
                      {CLASSIFICATION_LABELS[c]}
                    </option>
                  ))}
                </Select>
              </FormField>
            </div>
          ) : (
            <FormField id="conv-existing" label="Select Existing Buyer Profile" required>
              <Select
                id="conv-existing"
                value={existingBuyerId}
                onChange={(e) => setExistingBuyerId(e.target.value)}
              >
                <option value="">Choose buyer profile...</option>
                {buyersList.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.companyName} ({b.primaryEmail} — {b.country})
                  </option>
                ))}
              </Select>
            </FormField>
          )}

          {duplicateWarning ? (
            <div
              role="alert"
              className="space-y-3 rounded-md border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950"
            >
              <p className="font-bold">{duplicateWarning.message}</p>
              <div className="space-y-2">
                {duplicateWarning.candidates.map((cand) => (
                  <div
                    key={cand.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded border border-amber-200 bg-white p-2.5"
                  >
                    <span className="font-medium text-jd-navy">{cand.label}</span>
                    {cand.id ? (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={converting}
                        onClick={() =>
                          handleConvertLead({ mode: 'link_existing', existingBuyerId: cand.id })
                        }
                      >
                        Link Existing Buyer
                      </Button>
                    ) : null}
                  </div>
                ))}
              </div>
              <div className="border-t border-amber-200 pt-2">
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={converting}
                  onClick={() =>
                    handleConvertLead({
                      mode: 'create_new',
                      confirmCreateDespiteMatch: true,
                    })
                  }
                >
                  Confirm &amp; Create Separate Buyer Record Anyway
                </Button>
              </div>
            </div>
          ) : null}

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
            <Button variant="outline" onClick={() => setConvertOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              disabled={converting || (convertMode === 'link_existing' && !existingBuyerId)}
              onClick={() => handleConvertLead()}
            >
              {converting
                ? 'Converting...'
                : convertMode === 'link_existing'
                  ? 'Link Existing Buyer'
                  : 'Create Buyer Profile'}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={confirmDeleteOpen}
        onClose={() => setConfirmDeleteOpen(false)}
        title="Permanently Delete Enquiry?"
        description={`This removes ${detail.referenceCode} permanently from MongoDB. Consider archiving instead to retain trade history.`}
      >
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={() => setConfirmDeleteOpen(false)}>
            Cancel
          </Button>
          <Button variant="danger" disabled={deleting} onClick={handleDelete}>
            {deleting ? 'Deleting...' : 'Confirm Permanent Delete'}
          </Button>
        </div>
      </Modal>
    </div>
  );
}
