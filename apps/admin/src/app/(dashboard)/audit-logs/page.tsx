'use client';

import { useCallback, useEffect, useState } from 'react';
import { RefreshCw, Search } from 'lucide-react';
import { ApiClientError, createApiClient } from '@jd/api-client';
import {
  Badge,
  Button,
  DataTable,
  EmptyState,
  ErrorState,
  Input,
  LoadingState,
  Select,
} from '@jd/ui';

interface AuditRow {
  id: string;
  actorEmail: string | null;
  actorRole: string | null;
  action: string;
  resourceType: string;
  resourceId: string | null;
  ipAddress: string | null;
  status: 'success' | 'failure';
  createdAt: string;
}

export default function AuditLogsPage() {
  const [rows, setRows] = useState<AuditRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'success' | 'failure'>('all');

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const params = new URLSearchParams({ limit: '50' });
      if (search.trim()) params.set('search', search.trim());
      if (statusFilter !== 'all') params.set('status', statusFilter);

      const api = createApiClient();
      const res = await api.request<AuditRow[]>(`/admin/audit-logs?${params.toString()}`);
      setRows(res);
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Unable to fetch audit logs');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter]);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-jd-navy">Security &amp; Activity Audit Logs</h1>
          <p className="mt-1 text-sm text-jd-ink/75">
            Immutable record of logins, MFA events, password resets, and RBAC changes.
          </p>
        </div>
        <Button variant="outline" onClick={() => void loadLogs()}>
          <RefreshCw className="h-4 w-4" />
          <span>Refresh</span>
        </Button>
      </div>

      <div className="flex flex-wrap gap-3 rounded-lg border border-slate-200 bg-white p-4 shadow-card">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by action or actor email..."
            className="pl-9"
          />
        </div>
        <Select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | 'success' | 'failure')}
          className="w-44"
          aria-label="Filter by outcome"
        >
          <option value="all">All Outcomes</option>
          <option value="success">Success Only</option>
          <option value="failure">Failures Only</option>
        </Select>
      </div>

      {loading ? (
        <LoadingState label="Loading security audit trail..." />
      ) : errorMsg ? (
        <ErrorState message={errorMsg} />
      ) : rows.length === 0 ? (
        <EmptyState
          title="No matching audit events"
          description="Try clearing your search or status filter."
        />
      ) : (
        <DataTable
          columns={[
            {
              key: 'time',
              header: 'Timestamp',
              render: (r) => (
                <span className="text-xs text-jd-ink/80">
                  {new Date(r.createdAt).toLocaleString()}
                </span>
              ),
            },
            {
              key: 'action',
              header: 'Event Action',
              render: (r) => (
                <code className="rounded bg-jd-bg px-2 py-0.5 text-xs font-semibold text-jd-navy">
                  {r.action}
                </code>
              ),
            },
            {
              key: 'actor',
              header: 'Actor',
              render: (r) => (
                <div className="text-xs">
                  <div className="font-semibold text-jd-navy">{r.actorEmail ?? 'Anonymous'}</div>
                  <div className="text-jd-ink/60">{r.actorRole ?? '—'}</div>
                </div>
              ),
            },
            {
              key: 'status',
              header: 'Outcome',
              render: (r) => (
                <Badge tone={r.status === 'success' ? 'success' : 'danger'}>{r.status}</Badge>
              ),
            },
          ]}
          rows={rows}
          keyExtractor={(r) => r.id}
        />
      )}
    </div>
  );
}
