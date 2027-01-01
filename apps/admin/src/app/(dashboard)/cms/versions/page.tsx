'use client';

import { useCallback, useEffect, useState } from 'react';
import { Code2, RotateCcw } from 'lucide-react';
import { createApiClient, ApiClientError } from '@jd/api-client';
import { PERMISSIONS } from '@jd/shared';
import {
  Badge,
  Button,
  Card,
  CardContent,
  EmptyState,
  LoadingState,
  Modal,
  Select,
  useToast,
} from '@jd/ui';
import { useAdminAuth } from '@/lib/auth-context';
import type { AdminCmsVersionDto } from '@/lib/cms-types';

export default function VersionHistoryPage() {
  const { hasPermission } = useAdminAuth();
  const { pushToast } = useToast();

  const [versions, setVersions] = useState<AdminCmsVersionDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [entityFilter, setEntityFilter] = useState('all');
  const [inspecting, setInspecting] = useState<AdminCmsVersionDto | null>(null);
  const [rollingBackId, setRollingBackId] = useState<string | null>(null);

  const canRollback = hasPermission(PERMISSIONS.CMS_ROLLBACK);

  const loadVersions = useCallback(async () => {
    setLoading(true);
    try {
      const api = createApiClient();
      const qs = new URLSearchParams({ limit: '50' });
      if (entityFilter !== 'all') qs.set('entityType', entityFilter);
      const rows = await api.request<AdminCmsVersionDto[]>(`/admin/cms/versions?${qs.toString()}`);
      setVersions(rows);
    } catch (err) {
      pushToast({
        title: 'Failed to load version history',
        message: err instanceof ApiClientError ? err.message : 'Unable to fetch versions',
        tone: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [entityFilter, pushToast]);

  useEffect(() => {
    void loadVersions();
  }, [loadVersions]);

  async function handleRollback(version: AdminCmsVersionDto) {
    setRollingBackId(version.id);
    try {
      const api = createApiClient();
      const res = await api.request<{ restoredVersionNumber: number; newVersionNumber: number }>(
        `/admin/cms/versions/${version.id}/rollback`,
        { method: 'POST', body: '{}' },
      );
      pushToast({
        title: `Rolled back to v${res.restoredVersionNumber}`,
        message: `Live website restored and recorded as v${res.newVersionNumber}.`,
        tone: 'success',
      });
      await loadVersions();
    } catch (err) {
      pushToast({
        title: 'Rollback failed',
        message: err instanceof ApiClientError ? err.message : 'Unable to rollback snapshot',
        tone: 'error',
      });
    } finally {
      setRollingBackId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-2xl font-bold text-jd-navy">Version History &amp; Rollback</h1>
          <p className="mt-1 text-sm text-jd-ink/75">
            Every CMS publish creates an immutable snapshot enabling instant audit review and
            rollback to earlier published states.
          </p>
        </div>

        <Select
          value={entityFilter}
          onChange={(e) => setEntityFilter(e.target.value)}
          className="w-52"
        >
          <option value="all">All Snapshot Types</option>
          <option value="page">CMS Pages</option>
          <option value="site_settings">Global Site Settings</option>
        </Select>
      </div>

      {loading ? (
        <LoadingState label="Loading CMS version history..." />
      ) : versions.length === 0 ? (
        <EmptyState
          title="No published version snapshots yet"
          description="Publish a page or global site setting to create the first restorable snapshot."
        />
      ) : (
        <div className="space-y-3">
          {versions.map((v) => (
            <Card key={v.id}>
              <CardContent className="flex flex-wrap items-center justify-between gap-4 p-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="navy">v{v.versionNumber}</Badge>
                    <Badge tone="blue">{v.entityType}</Badge>
                    <span className="font-bold text-jd-navy">{v.changeSummary}</span>
                  </div>
                  <p className="text-xs text-slate-600">
                    Entity ID: <span className="font-mono">{v.entityId}</span> &bull; Published{' '}
                    {new Date(v.publishedAt).toLocaleString()}
                    {v.publishedBy
                      ? ` by ${v.publishedBy.fullName} (${v.publishedBy.email})`
                      : ''}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <Button size="sm" variant="outline" onClick={() => setInspecting(v)}>
                    <Code2 className="h-3.5 w-3.5" />
                    <span>Snapshot</span>
                  </Button>
                  {canRollback ? (
                    <Button
                      size="sm"
                      disabled={rollingBackId === v.id}
                      onClick={() => void handleRollback(v)}
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>
                        {rollingBackId === v.id
                          ? 'Restoring...'
                          : `Restore v${v.versionNumber}`}
                      </span>
                    </Button>
                  ) : null}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={inspecting !== null}
        onClose={() => setInspecting(null)}
        title={`Snapshot v${inspecting?.versionNumber ?? ''} (${inspecting?.entityType ?? ''})`}
        className="max-w-3xl"
      >
        <pre className="max-h-[60vh] overflow-auto rounded-lg bg-slate-950 p-4 text-xs text-slate-100">
          {inspecting ? JSON.stringify(inspecting.snapshot, null, 2) : ''}
        </pre>
      </Modal>
    </div>
  );
}
