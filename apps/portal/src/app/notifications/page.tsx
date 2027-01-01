'use client';

import { useCallback, useEffect, useState } from 'react';
import { Bell, Check } from 'lucide-react';
import { createApiClient, ApiClientError } from '@jd/api-client';
import { Badge, Button, Card, CardContent, EmptyState, LoadingState, useToast } from '@jd/ui';
import { PortalShell } from '@/components/PortalShell';
import { formatDateTime } from '@/lib/portal-types';

interface PortalNotificationDto {
  id: string;
  eventType: string;
  subject: string;
  readAt: string | null;
  createdAt: string;
}

function PortalNotificationsContent() {
  const { pushToast } = useToast();
  const [items, setItems] = useState<PortalNotificationDto[]>([]);
  const [loading, setLoading] = useState(true);

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    try {
      const api = createApiClient();
      const data = await api.request<PortalNotificationDto[]>('/portal/notifications', {
        cache: 'no-store',
      });
      setItems(data);
    } catch (err) {
      pushToast({
        title: 'Failed to load notifications',
        message: err instanceof ApiClientError ? err.message : 'Unable to fetch alerts',
        tone: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [pushToast]);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  async function markRead(id: string) {
    try {
      const api = createApiClient();
      await api.request(`/portal/notifications/${id}/read`, { method: 'PATCH', body: '{}' });
      setItems((prev) =>
        prev.map((n) => (n.id === id ? { ...n, readAt: new Date().toISOString() } : n)),
      );
    } catch (err) {
      pushToast({
        title: 'Update failed',
        message: err instanceof ApiClientError ? err.message : 'Unable to mark read',
        tone: 'error',
      });
    }
  }

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-5">
        <div className="flex items-center gap-2">
          <Bell className="h-6 w-6 text-jd-blue" />
          <h1 className="text-2xl font-bold text-jd-navy">Status Notifications</h1>
        </div>
        <p className="mt-1 text-sm text-jd-ink/75">
          Alerts for RFQ acknowledgements, new &amp; revised quotations, and validity reminders.
        </p>
      </div>

      {loading && items.length === 0 ? (
        <LoadingState label="Loading notifications..." />
      ) : items.length === 0 ? (
        <EmptyState title="No notifications yet" description="You are all caught up." />
      ) : (
        <div className="space-y-3">
          {items.map((n) => (
            <Card key={n.id} className={n.readAt ? 'opacity-80' : 'border-jd-blue/40'}>
              <CardContent className="flex flex-wrap items-center justify-between gap-4 p-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Badge tone={n.readAt ? 'neutral' : 'blue'}>
                      {n.readAt ? 'Read' : 'Unread'}
                    </Badge>
                    <span className="font-semibold text-jd-navy">{n.subject}</span>
                  </div>
                  <p className="text-xs text-jd-ink/60">{formatDateTime(n.createdAt)}</p>
                </div>
                {!n.readAt ? (
                  <Button size="sm" variant="outline" onClick={() => markRead(n.id)}>
                    <Check className="h-3.5 w-3.5" />
                    <span>Mark Read</span>
                  </Button>
                ) : null}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

export default function PortalNotificationsPage() {
  return (
    <PortalShell>
      <PortalNotificationsContent />
    </PortalShell>
  );
}
