'use client';

import { useCallback, useEffect, useState } from 'react';
import { createApiClient, ApiClientError } from '@jd/api-client';
import { LoadingState, Select, useToast } from '@jd/ui';
import type { AdminCmsPageDto } from '@/lib/cms-types';
import { CmsPageBuilder } from '@/components/cms/CmsPageBuilder';

export default function SectionManagerPage() {
  const { pushToast } = useToast();
  const [pages, setPages] = useState<AdminCmsPageDto[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const api = createApiClient();
      const rows = await api.request<AdminCmsPageDto[]>('/admin/cms/pages');
      setPages(rows);
      if (rows[0]) {
        setSelectedId((prev) => prev || rows[0]!.id);
      }
    } catch (err) {
      pushToast({
        title: 'Failed to load pages',
        message: err instanceof ApiClientError ? err.message : 'Unable to fetch pages',
        tone: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [pushToast]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) {
    return <LoadingState label="Loading Section Manager..." />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-slate-200 bg-white p-4">
        <div>
          <p className="text-xs font-bold text-jd-gold uppercase">Section Manager</p>
          <p className="text-sm text-jd-ink/80">
            Select any website page below to add, reorder, hide/show, style, and publish content
            sections.
          </p>
        </div>
        <Select
          value={selectedId}
          onChange={(e) => setSelectedId(e.target.value)}
          className="w-72"
          aria-label="Select page to manage sections"
        >
          {pages.map((p) => (
            <option key={p.id} value={p.id}>
              {p.title} (/{p.slug === 'home' ? '' : p.slug}) &bull; {p.draftSections.length} sections
            </option>
          ))}
        </Select>
      </div>

      {selectedId ? (
        <CmsPageBuilder
          key={selectedId}
          pageId={selectedId}
          titleLabel="Section Manager Workspace"
        />
      ) : null}
    </div>
  );
}
