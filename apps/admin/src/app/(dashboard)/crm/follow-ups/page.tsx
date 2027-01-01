'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Bell, CalendarClock, CheckCircle2, ExternalLink } from 'lucide-react';
import { createApiClient, ApiClientError } from '@jd/api-client';
import { PERMISSIONS } from '@jd/shared';
import { Badge, Button, Card, CardContent, EmptyState, LoadingState, useToast } from '@jd/ui';
import { useAdminAuth } from '@/lib/auth-context';
import { formatDateTime, type AdminEnquiryDto } from '@/lib/crm-types';

type QueueTab = 'pending' | 'overdue' | 'completed';

export default function FollowUpsQueuePage() {
  const { hasPermission } = useAdminAuth();
  const { pushToast } = useToast();
  const canWrite = hasPermission(PERMISSIONS.ENQUIRIES_WRITE);

  const [tab, setTab] = useState<QueueTab>('pending');
  const [items, setItems] = useState<AdminEnquiryDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadQueue = useCallback(async () => {
    setLoading(true);
    try {
      const api = createApiClient();
      const res = await api.requestPaginated<AdminEnquiryDto[]>(
        `/admin/crm/enquiries?followUpFilter=${tab}&limit=50`,
        { cache: 'no-store' },
      );
      setItems(res.data);
    } catch (err) {
      pushToast({
        title: 'Failed to load follow-ups',
        message: err instanceof ApiClientError ? err.message : 'Unable to fetch follow-up queue',
        tone: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [tab, pushToast]);

  useEffect(() => {
    loadQueue();
  }, [loadQueue]);

  async function triggerAction(
    enquiryId: string,
    payload: { markCompleted?: boolean; sendReminderEmail?: boolean },
    successMsg: string,
  ) {
    setBusyId(enquiryId);
    try {
      const api = createApiClient();
      await api.request(`/admin/crm/enquiries/${enquiryId}/follow-up`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      pushToast({ title: 'Follow-Up Updated', message: successMsg, tone: 'success' });
      await loadQueue();
    } catch (err) {
      pushToast({
        title: 'Action failed',
        message: err instanceof ApiClientError ? err.message : 'Unable to update follow-up',
        tone: 'error',
      });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <div className="flex items-center gap-2">
            <CalendarClock className="h-6 w-6 text-jd-blue" />
            <h1 className="text-2xl font-bold text-jd-navy">Follow-Ups &amp; Reminders Queue</h1>
          </div>
          <p className="mt-1 text-sm text-jd-ink/75">
            Track upcoming, overdue, and completed enquiry follow-ups and dispatch staff reminder
            notifications.
          </p>
        </div>

        <div className="flex rounded-lg border border-slate-200 bg-white p-1">
          {(['pending', 'overdue', 'completed'] as QueueTab[]).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`rounded-md px-3.5 py-1.5 text-xs font-semibold capitalize transition-colors ${
                tab === t ? 'bg-jd-navy text-white' : 'text-jd-ink/75 hover:bg-slate-100'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      {loading && items.length === 0 ? (
        <LoadingState label="Loading follow-up schedule..." />
      ) : items.length === 0 ? (
        <EmptyState
          title={`No ${tab} follow-ups`}
          description="Schedule follow-up reminders directly inside any enquiry workspace."
        />
      ) : (
        <div className="space-y-3">
          {items.map((enq) => {
            const isOverdue =
              !enq.followUpCompletedAt &&
              enq.followUpAt &&
              new Date(enq.followUpAt).getTime() < Date.now();
            return (
              <Card key={enq.id}>
                <CardContent className="flex flex-wrap items-center justify-between gap-4 p-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/crm/enquiries/${enq.id}`}
                        className="font-mono text-xs font-bold text-jd-blue hover:underline"
                      >
                        {enq.referenceCode}
                      </Link>
                      <span className="font-semibold text-jd-navy">{enq.companyName}</span>
                      <Badge tone={isOverdue ? 'danger' : enq.followUpCompletedAt ? 'success' : 'warning'}>
                        {enq.followUpCompletedAt
                          ? `Completed ${formatDateTime(enq.followUpCompletedAt)}`
                          : isOverdue
                            ? `Overdue: ${formatDateTime(enq.followUpAt)}`
                            : `Due: ${formatDateTime(enq.followUpAt)}`}
                      </Badge>
                    </div>
                    <p className="text-xs text-jd-ink/80">
                      Commodity: <strong>{enq.productInterest}</strong> &bull; Contact:{' '}
                      {enq.contactName} ({enq.email}) &bull; Assignee:{' '}
                      <strong>{enq.assignedTo?.fullName ?? 'Unassigned'}</strong>
                    </p>
                    {enq.followUpNote ? (
                      <p className="text-xs italic text-jd-ink/75">Note: {enq.followUpNote}</p>
                    ) : null}
                    {enq.followUpReminderSentAt ? (
                      <p className="text-[11px] text-emerald-700">
                        Last reminder sent: {formatDateTime(enq.followUpReminderSentAt)}
                      </p>
                    ) : null}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {canWrite && !enq.followUpCompletedAt ? (
                      <>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busyId === enq.id}
                          onClick={() =>
                            triggerAction(
                              enq.id,
                              { sendReminderEmail: true },
                              `Reminder notification sent for ${enq.referenceCode}`,
                            )
                          }
                        >
                          <Bell className="h-3.5 w-3.5" />
                          <span>Send Reminder</span>
                        </Button>
                        <Button
                          size="sm"
                          disabled={busyId === enq.id}
                          onClick={() =>
                            triggerAction(
                              enq.id,
                              { markCompleted: true },
                              `Marked follow-up completed for ${enq.referenceCode}`,
                            )
                          }
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Mark Done</span>
                        </Button>
                      </>
                    ) : null}
                    <Link href={`/crm/enquiries/${enq.id}`}>
                      <Button size="sm" variant="ghost">
                        <ExternalLink className="h-3.5 w-3.5" />
                        <span>Open</span>
                      </Button>
                    </Link>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
