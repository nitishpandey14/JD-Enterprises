'use client';

import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  ArrowLeft,
  Download,
  FileSpreadsheet,
  FileText,
  MessageSquarePlus,
  Paperclip,
  Save,
  UserCheck,
} from 'lucide-react';
import { createApiClient, ApiClientError } from '@jd/api-client';
import { PERMISSIONS, RFQ_STATUSES, type RfqDto, type RfqStatus } from '@jd/shared';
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
  Select,
  Textarea,
  useToast,
} from '@jd/ui';
import { useAdminAuth } from '@/lib/auth-context';
import {
  downloadAdminCrmFile,
  formatDateShort,
  formatDateTime,
  type CrmStaffMemberDto,
} from '@/lib/crm-types';
import { RFQ_STATUS_LABELS, RFQ_STATUS_TONES } from '@/lib/rfq-quotation-types';

export default function AdminRfqDetailPage() {
  const params = useParams<{ id: string }>();
  const rfqId = String(params.id);
  const { hasPermission } = useAdminAuth();
  const { pushToast } = useToast();

  const canWrite = hasPermission(PERMISSIONS.RFQS_WRITE);
  const canAssign = hasPermission(PERMISSIONS.RFQS_ASSIGN);
  const canWriteQuotes = hasPermission(PERMISSIONS.QUOTATIONS_WRITE);

  const [rfq, setRfq] = useState<RfqDto | null>(null);
  const [staff, setStaff] = useState<CrmStaffMemberDto[]>([]);
  const [loading, setLoading] = useState(true);

  const [statusInput, setStatusInput] = useState<RfqStatus>('submitted');
  const [statusNote, setStatusNote] = useState('');
  const [updatingStatus, setUpdatingStatus] = useState(false);

  const [assigneeId, setAssigneeId] = useState('');
  const [assignNote, setAssignNote] = useState('');
  const [assigning, setAssigning] = useState(false);

  const [commentText, setCommentText] = useState('');
  const [commentBuyerVisible, setCommentBuyerVisible] = useState(false);
  const [addingComment, setAddingComment] = useState(false);

  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const loadRfq = useCallback(async () => {
    setLoading(true);
    try {
      const api = createApiClient();
      const [detail, staffList] = await Promise.all([
        api.request<RfqDto>(`/admin/rfqs/${rfqId}`, { cache: 'no-store' }),
        api.request<CrmStaffMemberDto[]>('/admin/crm/staff', { cache: 'no-store' }),
      ]);
      setRfq(detail);
      setStatusInput(detail.status);
      setAssigneeId(detail.assignedTo?.id ?? '');
      setStaff(staffList);
    } catch (err) {
      pushToast({
        title: 'Failed to load RFQ',
        message: err instanceof ApiClientError ? err.message : 'Unable to fetch RFQ',
        tone: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [pushToast, rfqId]);

  useEffect(() => {
    loadRfq();
  }, [loadRfq]);

  async function handleStatusSave(e: FormEvent) {
    e.preventDefault();
    setUpdatingStatus(true);
    try {
      const api = createApiClient();
      await api.request(`/admin/rfqs/${rfqId}/status`, {
        method: 'POST',
        body: JSON.stringify({
          status: statusInput,
          note: statusNote.trim() || undefined,
        }),
      });
      setStatusNote('');
      pushToast({ title: 'RFQ Status Updated', tone: 'success' });
      await loadRfq();
    } catch (err) {
      pushToast({
        title: 'Status update failed',
        message: err instanceof ApiClientError ? err.message : 'Unable to update status',
        tone: 'error',
      });
    } finally {
      setUpdatingStatus(false);
    }
  }

  async function handleAssign(e: FormEvent) {
    e.preventDefault();
    setAssigning(true);
    try {
      const api = createApiClient();
      await api.request(`/admin/rfqs/${rfqId}/assign`, {
        method: 'POST',
        body: JSON.stringify({
          assignedTo: assigneeId || null,
          note: assignNote.trim() || undefined,
        }),
      });
      setAssignNote('');
      pushToast({ title: 'RFQ Assignment Saved', tone: 'success' });
      await loadRfq();
    } catch (err) {
      pushToast({
        title: 'Assignment failed',
        message: err instanceof ApiClientError ? err.message : 'Unable to assign staff',
        tone: 'error',
      });
    } finally {
      setAssigning(false);
    }
  }

  async function handleComment(e: FormEvent) {
    e.preventDefault();
    if (commentText.trim().length < 2) return;
    setAddingComment(true);
    try {
      const api = createApiClient();
      await api.request(`/admin/rfqs/${rfqId}/comments`, {
        method: 'POST',
        body: JSON.stringify({
          comment: commentText.trim(),
          isBuyerVisible: commentBuyerVisible,
        }),
      });
      setCommentText('');
      pushToast({ title: 'Comment Added', tone: 'success' });
      await loadRfq();
    } catch (err) {
      pushToast({
        title: 'Comment failed',
        message: err instanceof ApiClientError ? err.message : 'Unable to post comment',
        tone: 'error',
      });
    } finally {
      setAddingComment(false);
    }
  }

  async function handleFileUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const api = createApiClient();
      const body = new FormData();
      body.append('file', file);
      await api.request(`/admin/rfqs/${rfqId}/attachments`, { method: 'POST', body });
      pushToast({ title: 'Attachment Uploaded', message: file.name, tone: 'success' });
      await loadRfq();
    } catch (err) {
      pushToast({
        title: 'Upload failed',
        message: err instanceof ApiClientError ? err.message : 'Unable to upload file',
        tone: 'error',
      });
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  }

  if (loading && !rfq) {
    return <LoadingState label="Loading RFQ details..." />;
  }
  if (!rfq) {
    return <EmptyState title="RFQ not found" description="Requested RFQ could not be located." />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <Link
            href="/rfqs"
            className="mb-2 inline-flex items-center gap-1.5 text-xs font-semibold text-jd-blue hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to RFQs</span>
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-mono text-2xl font-bold text-jd-navy">{rfq.rfqNumber}</h1>
            <Badge tone={RFQ_STATUS_TONES[rfq.status]}>{RFQ_STATUS_LABELS[rfq.status]}</Badge>
            <Badge tone="neutral">{rfq.source.replace(/_/g, ' ')}</Badge>
          </div>
          <p className="mt-1 text-sm text-jd-ink/75">
            Buyer:{' '}
            <Link href={`/crm/buyers/${rfq.buyer.id}`} className="font-semibold text-jd-blue underline">
              {rfq.buyer.companyName}
            </Link>{' '}
            ({rfq.buyer.country})
            {rfq.enquiry ? (
              <>
                {' '}
                &bull; Source Enquiry:{' '}
                <Link href={`/crm/enquiries/${rfq.enquiry.id}`} className="font-mono text-jd-blue underline">
                  {rfq.enquiry.referenceCode}
                </Link>
              </>
            ) : null}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {rfq.quotation ? (
            <Link href={`/quotations/${rfq.quotation.id}`}>
              <Button size="sm" variant="secondary">
                <FileSpreadsheet className="h-4 w-4" />
                <span>
                  Open Quotation ({rfq.quotation.quoteNumber} Rev #{rfq.quotation.revisionNumber})
                </span>
              </Button>
            </Link>
          ) : canWriteQuotes ? (
            <Link href={`/quotations/new?rfqId=${rfq.id}`}>
              <Button size="sm">
                <FileSpreadsheet className="h-4 w-4" />
                <span>Create Quotation from RFQ</span>
              </Button>
            </Link>
          ) : null}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader>
              <span className="font-bold text-jd-navy">
                Requested Commodities &amp; Logistics ({rfq.items.length} Items)
              </span>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-jd-bg/60 font-bold text-jd-navy uppercase">
                      <th className="px-3 py-2">Commodity</th>
                      <th className="px-3 py-2">Grade &amp; Specs</th>
                      <th className="px-3 py-2">Packaging</th>
                      <th className="px-3 py-2 text-right">Quantity</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {rfq.items.map((it, i) => (
                      <tr key={i}>
                        <td className="px-3 py-2.5 font-semibold text-jd-navy">{it.productName}</td>
                        <td className="px-3 py-2.5">
                          <p className="font-medium text-jd-ink">{it.grade}</p>
                          {it.specifications ? (
                            <p className="text-[11px] text-jd-ink/70">{it.specifications}</p>
                          ) : null}
                        </td>
                        <td className="px-3 py-2.5">{it.packagingRequirement || '—'}</td>
                        <td className="px-3 py-2.5 text-right font-mono font-bold text-jd-navy">
                          {it.quantity} {it.unit}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="grid gap-3 rounded-md bg-jd-bg/60 p-4 text-xs sm:grid-cols-2">
                <div>
                  <span className="text-jd-ink/65">Destination:</span>{' '}
                  <strong className="text-jd-navy">
                    {rfq.destinationPort}, {rfq.destinationCountry}
                  </strong>
                </div>
                <div>
                  <span className="text-jd-ink/65">Preferred Incoterm:</span>{' '}
                  <strong className="text-jd-navy">{rfq.incoterm}</strong>
                </div>
                <div>
                  <span className="text-jd-ink/65">Target Delivery Date:</span>{' '}
                  <strong className="text-jd-navy">
                    {formatDateShort(rfq.preferredDeliveryDate)}
                  </strong>
                </div>
                <div>
                  <span className="text-jd-ink/65">Payment Preference:</span>{' '}
                  <strong className="text-jd-navy">{rfq.paymentPreferences || '—'}</strong>
                </div>
                {rfq.buyerNotes ? (
                  <div className="sm:col-span-2">
                    <span className="text-jd-ink/65">Buyer Notes:</span>{' '}
                    <p className="mt-0.5 text-jd-navy">{rfq.buyerNotes}</p>
                  </div>
                ) : null}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex items-center justify-between">
              <span className="flex items-center gap-2 font-bold text-jd-navy">
                <Paperclip className="h-4 w-4 text-jd-blue" />
                RFQ Attachments ({rfq.attachments.length})
              </span>
              {canWrite ? (
                <>
                  <input
                    ref={fileRef}
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xls,.xlsx,.csv,.txt"
                    className="sr-only"
                    onChange={handleFileUpload}
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={uploading}
                    onClick={() => fileRef.current?.click()}
                  >
                    <Paperclip className="h-3.5 w-3.5" />
                    <span>{uploading ? 'Uploading...' : 'Attach File'}</span>
                  </Button>
                </>
              ) : null}
            </CardHeader>
            <CardContent>
              {rfq.attachments.length === 0 ? (
                <p className="text-xs text-jd-ink/65">No attachments uploaded yet.</p>
              ) : (
                <ul className="space-y-2 text-xs">
                  {rfq.attachments.map((att, i) => (
                    <li
                      key={`${att.documentId ?? i}`}
                      className="flex items-center justify-between rounded border border-slate-200 px-3 py-2"
                    >
                      <span className="flex items-center gap-2 font-medium text-jd-navy">
                        <FileText className="h-3.5 w-3.5 text-jd-blue" />
                        <span>{att.filename}</span>
                      </span>
                      {att.documentId ? (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() =>
                            downloadAdminCrmFile(
                              `/admin/crm/documents/${att.documentId}/download`,
                              att.filename,
                            )
                          }
                        >
                          <Download className="h-3.5 w-3.5" />
                        </Button>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <span className="flex items-center gap-2 font-bold text-jd-navy">
                <MessageSquarePlus className="h-4 w-4 text-jd-blue" />
                RFQ Comments &amp; Clarifications ({rfq.comments.length})
              </span>
            </CardHeader>
            <CardContent className="space-y-4">
              {canWrite ? (
                <form onSubmit={handleComment} className="space-y-2">
                  <Textarea
                    rows={2}
                    value={commentText}
                    onChange={(e) => setCommentText(e.target.value)}
                    placeholder="Add internal review notes or buyer-visible clarification reply..."
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="flex items-center gap-2 text-xs text-jd-navy">
                      <input
                        type="checkbox"
                        checked={commentBuyerVisible}
                        onChange={(e) => setCommentBuyerVisible(e.target.checked)}
                      />
                      <span>Visible in Buyer Portal</span>
                    </label>
                    <Button type="submit" size="sm" disabled={addingComment || commentText.trim().length < 2}>
                      {addingComment ? 'Posting...' : 'Post Comment'}
                    </Button>
                  </div>
                </form>
              ) : null}

              <div className="space-y-2 text-xs">
                {[...rfq.comments].reverse().map((c, i) => (
                  <div key={i} className="rounded border border-slate-200 bg-white p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <strong className="text-jd-navy">{c.authorName}</strong>
                        <Badge tone={c.isBuyerVisible ? 'blue' : 'neutral'} className="text-[10px]">
                          {c.isBuyerVisible ? 'Buyer Visible' : 'Internal Only'}
                        </Badge>
                      </div>
                      <span className="text-jd-ink/60">{formatDateTime(c.createdAt)}</span>
                    </div>
                    <p className="mt-1 text-jd-ink">{c.comment}</p>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <span className="font-bold text-jd-navy">
                RFQ Activity Timeline ({rfq.activities.length})
              </span>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              {[...rfq.activities].reverse().map((a) => (
                <div key={a.id} className="flex flex-wrap items-center justify-between rounded border border-slate-100 px-3 py-2">
                  <div>
                    <p className="font-medium text-jd-navy">{a.summary}</p>
                    <p className="text-jd-ink/65">{a.actorName || a.actorEmail || 'System'}</p>
                  </div>
                  <span className="text-jd-ink/60">{formatDateTime(a.createdAt)}</span>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <span className="font-bold text-jd-navy">RFQ Status Workflow</span>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleStatusSave} className="space-y-3">
                <FormField id="rfq-status-sel" label="Current Status">
                  <Select
                    id="rfq-status-sel"
                    disabled={!canWrite}
                    value={statusInput}
                    onChange={(e) => setStatusInput(e.target.value as RfqStatus)}
                  >
                    {RFQ_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {RFQ_STATUS_LABELS[s]}
                      </option>
                    ))}
                  </Select>
                </FormField>
                {canWrite ? (
                  <>
                    <FormField id="rfq-status-note" label="Status Note (Optional)">
                      <Input
                        id="rfq-status-note"
                        value={statusNote}
                        onChange={(e) => setStatusNote(e.target.value)}
                      />
                    </FormField>
                    <Button type="submit" size="sm" className="w-full" disabled={updatingStatus}>
                      <Save className="h-3.5 w-3.5" />
                      <span>{updatingStatus ? 'Updating...' : 'Save Status'}</span>
                    </Button>
                  </>
                ) : null}
              </form>

              <div className="mt-4 space-y-1.5 border-t border-slate-100 pt-3 text-xs">
                <p className="font-bold text-jd-navy uppercase">Status History</p>
                {[...rfq.statusHistory].reverse().map((h, i) => (
                  <div key={i} className="flex justify-between text-jd-ink/75">
                    <span>{RFQ_STATUS_LABELS[h.status]}</span>
                    <span>{formatDateTime(h.createdAt)}</span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <span className="flex items-center gap-2 font-bold text-jd-navy">
                <UserCheck className="h-4 w-4 text-jd-blue" />
                Sales Specialist Assignment
              </span>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleAssign} className="space-y-3">
                <FormField id="rfq-staff" label="Assigned Staff">
                  <Select
                    id="rfq-staff"
                    disabled={!canAssign}
                    value={assigneeId}
                    onChange={(e) => setAssigneeId(e.target.value)}
                  >
                    <option value="">Unassigned</option>
                    {staff.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.fullName}
                      </option>
                    ))}
                  </Select>
                </FormField>
                {canAssign ? (
                  <>
                    <Input
                      placeholder="Assignment note..."
                      value={assignNote}
                      onChange={(e) => setAssignNote(e.target.value)}
                    />
                    <Button type="submit" size="sm" className="w-full" disabled={assigning}>
                      {assigning ? 'Saving...' : 'Update Assignment'}
                    </Button>
                  </>
                ) : null}
              </form>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
