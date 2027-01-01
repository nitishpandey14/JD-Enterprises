'use client';

import {
  Activity,
  Bell,
  Building2,
  CalendarClock,
  CheckCircle2,
  FileText,
  Mail,
  MessageSquare,
  RefreshCw,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import type { CrmTimelineEvent } from '@jd/shared';
import { Badge, EmptyState } from '@jd/ui';
import { formatDateTime } from '@/lib/crm-types';

const EVENT_CONFIG: Record<
  CrmTimelineEvent['eventType'],
  { label: string; tone: 'navy' | 'blue' | 'gold' | 'neutral' | 'success' | 'warning' | 'danger' }
> = {
  enquiry_received: { label: 'Enquiry Received', tone: 'blue' },
  staff_assigned: { label: 'Staff Assigned', tone: 'navy' },
  note_added: { label: 'Internal Note', tone: 'neutral' },
  follow_up_scheduled: { label: 'Follow-Up Scheduled', tone: 'warning' },
  follow_up_completed: { label: 'Follow-Up Done', tone: 'success' },
  reminder_sent: { label: 'Reminder Dispatched', tone: 'gold' },
  email_sent: { label: 'Email Notification', tone: 'blue' },
  communication_logged: { label: 'Communication', tone: 'navy' },
  quotation_created: { label: 'Quotation Created', tone: 'gold' },
  order_created: { label: 'Order Created', tone: 'success' },
  status_changed: { label: 'Status Changed', tone: 'warning' },
  lead_qualified: { label: 'Lead Qualified', tone: 'gold' },
  lead_converted: { label: 'Lead Converted', tone: 'success' },
  buyer_created: { label: 'Buyer Created', tone: 'success' },
  document_uploaded: { label: 'Document Uploaded', tone: 'blue' },
};

function EventIcon({ type }: { type: CrmTimelineEvent['eventType'] }) {
  const cls = 'h-4 w-4 text-jd-blue shrink-0';
  switch (type) {
    case 'staff_assigned':
      return <UserCheck className={cls} />;
    case 'note_added':
    case 'communication_logged':
      return <MessageSquare className={cls} />;
    case 'follow_up_scheduled':
      return <CalendarClock className="h-4 w-4 shrink-0 text-amber-700" />;
    case 'follow_up_completed':
    case 'lead_converted':
      return <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />;
    case 'reminder_sent':
      return <Bell className="h-4 w-4 shrink-0 text-jd-gold" />;
    case 'email_sent':
      return <Mail className={cls} />;
    case 'buyer_created':
      return <Building2 className="h-4 w-4 shrink-0 text-emerald-700" />;
    case 'document_uploaded':
    case 'quotation_created':
    case 'order_created':
      return <FileText className={cls} />;
    case 'lead_qualified':
      return <Sparkles className="h-4 w-4 shrink-0 text-jd-gold" />;
    case 'status_changed':
      return <RefreshCw className={cls} />;
    default:
      return <Activity className={cls} />;
  }
}

export function CrmTimelineView({ events }: { events: CrmTimelineEvent[] }) {
  if (!events || events.length === 0) {
    return (
      <EmptyState
        title="No CRM activity recorded yet"
        description="Status changes, assignments, internal notes, emails, follow-ups, and conversions appear here chronologically."
      />
    );
  }

  return (
    <ol className="space-y-3" data-testid="crm-activity-timeline">
      {events.map((ev) => {
        const cfg = EVENT_CONFIG[ev.eventType] ?? {
          label: ev.eventType,
          tone: 'neutral' as const,
        };
        return (
          <li
            key={ev.id}
            className="flex items-start gap-3 rounded-lg border border-slate-200 bg-white p-3.5 text-sm shadow-sm"
          >
            <div className="mt-0.5 rounded-full bg-jd-bg p-2">
              <EventIcon type={ev.eventType} />
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={cfg.tone}>{cfg.label}</Badge>
                  {ev.sourceRecordType ? (
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] uppercase text-slate-600">
                      {ev.sourceRecordType}
                    </span>
                  ) : null}
                </div>
                <time className="text-xs text-jd-ink/60" dateTime={ev.createdAt}>
                  {formatDateTime(ev.createdAt)}
                </time>
              </div>
              <p className="font-medium text-jd-navy">{ev.summary}</p>
              <p className="text-xs text-jd-ink/70">
                Actor:{' '}
                <span className="font-medium text-jd-ink">
                  {ev.actorName || ev.actorEmail || 'System / Public Form'}
                </span>
                {ev.actorEmail && ev.actorName && ev.actorEmail !== ev.actorName
                  ? ` (${ev.actorEmail})`
                  : ''}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
