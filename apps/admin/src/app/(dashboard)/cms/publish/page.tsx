'use client';

import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Rocket } from 'lucide-react';
import { createApiClient, ApiClientError } from '@jd/api-client';
import { PERMISSIONS } from '@jd/shared';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  LoadingState,
  useToast,
} from '@jd/ui';
import { useAdminAuth } from '@/lib/auth-context';
import type { AdminCmsOverviewResponse } from '@/lib/cms-types';
import { PublishConfirmModal } from '@/components/cms/PublishConfirmModal';

export default function PublishManagementPage() {
  const { hasPermission } = useAdminAuth();
  const { pushToast } = useToast();

  const [overview, setOverview] = useState<AdminCmsOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [publishMode, setPublishMode] = useState<{
    type: 'all' | 'page' | 'site_settings';
    id?: string;
    label: string;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const canPublish = hasPermission(PERMISSIONS.CMS_PUBLISH);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const api = createApiClient();
      const res = await api.request<AdminCmsOverviewResponse>('/admin/cms/overview');
      setOverview(res);
    } catch (err) {
      pushToast({
        title: 'Failed to load publish queue',
        message: err instanceof ApiClientError ? err.message : 'Unable to load status',
        tone: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [pushToast]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  async function handleConfirmPublish(changeSummary: string) {
    if (!publishMode) return;
    setSubmitting(true);
    try {
      const api = createApiClient();
      if (publishMode.type === 'all') {
        const res = await api.request<{ publishedCount: number }>('/admin/cms/publish-all', {
          method: 'POST',
          body: JSON.stringify({ changeSummary }),
        });
        pushToast({
          title: `Published ${res.publishedCount} pending update(s)`,
          tone: 'success',
        });
      } else if (publishMode.type === 'site_settings') {
        await api.request('/admin/cms/site-settings/publish', {
          method: 'POST',
          body: JSON.stringify({ changeSummary }),
        });
        pushToast({ title: 'Published Global Site Settings', tone: 'success' });
      } else if (publishMode.id) {
        await api.request(`/admin/cms/pages/${publishMode.id}/publish`, {
          method: 'POST',
          body: JSON.stringify({ changeSummary }),
        });
        pushToast({ title: `Published ${publishMode.label}`, tone: 'success' });
      }
      setPublishMode(null);
      await loadOverview();
    } catch (err) {
      pushToast({
        title: 'Publish failed',
        message: err instanceof ApiClientError ? err.message : 'Request rejected',
        tone: 'error',
      });
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return <LoadingState label="Loading Publish Management queue..." />;
  }

  const pending = overview?.pendingItems ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-2xl font-bold text-jd-navy">Publish Management</h1>
          <p className="mt-1 text-sm text-jd-ink/75">
            Review every pending website draft change before pushing updates live, snapshot
            versions, and invalidate CDN/SSR cache.
          </p>
        </div>

        {canPublish && pending.length > 0 ? (
          <Button
            size="sm"
            onClick={() =>
              setPublishMode({
                type: 'all',
                label: 'All Pending Website Updates',
              })
            }
          >
            <Rocket className="h-4 w-4" />
            <span>Publish All Pending ({pending.length})</span>
          </Button>
        ) : null}
      </div>

      {!canPublish ? (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          Read-only view: Only authorized staff with <span className="font-mono">cms:publish</span>{' '}
          permission can push draft revisions to the live website.
        </div>
      ) : null}

      {pending.length === 0 ? (
        <Card>
          <CardContent className="flex items-center gap-3 p-8 text-sm text-emerald-900">
            <CheckCircle2 className="h-5 w-5 text-emerald-600" />
            <span>All website pages and global settings are fully in sync with the live site.</span>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader>
            <h2 className="text-base font-bold text-jd-navy">
              Pending Drafts Ready for Publish ({pending.length})
            </h2>
          </CardHeader>
          <CardContent className="space-y-3">
            {pending.map((item) => (
              <div
                key={`${item.type}-${item.id}`}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 p-4"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <Badge tone="gold">
                      {item.type === 'site_settings' ? 'Global Settings' : 'Page Draft'}
                    </Badge>
                    <span className="font-bold text-jd-navy">{item.label}</span>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    {item.updatedAt
                      ? `Draft saved ${new Date(item.updatedAt).toLocaleString()}`
                      : 'Modified draft'}
                  </p>
                </div>

                {canPublish ? (
                  <Button
                    size="sm"
                    onClick={() =>
                      setPublishMode({
                        type: item.type,
                        id: item.id,
                        label: item.label,
                      })
                    }
                  >
                    <Rocket className="h-3.5 w-3.5" />
                    <span>Publish Item</span>
                  </Button>
                ) : null}
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <PublishConfirmModal
        open={publishMode !== null}
        onClose={() => setPublishMode(null)}
        submitting={submitting}
        defaultSummary={
          publishMode ? `Published ${publishMode.label}` : 'Publish website updates'
        }
        onConfirm={handleConfirmPublish}
      />
    </div>
  );
}
