'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  Archive,
  Copy,
  Edit3,
  ExternalLink,
  Plus,
  Rocket,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { createApiClient, ApiClientError } from '@jd/api-client';
import { PERMISSIONS } from '@jd/shared';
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
import type { AdminCmsPageDto } from '@/lib/cms-types';
import { PublishConfirmModal } from '@/components/cms/PublishConfirmModal';

function toCleanSlug(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9/]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[-/]+|[-/]+$/g, '');
}

export default function CmsPagesManagerPage() {
  const { hasPermission } = useAdminAuth();
  const { pushToast } = useToast();

  const [pages, setPages] = useState<AdminCmsPageDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('all');

  const [createOpen, setCreateOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newSlug, setNewSlug] = useState('');
  const [newHeading, setNewHeading] = useState('');
  const [newSubheading, setNewSubheading] = useState('');
  const [newVisibility, setNewVisibility] = useState<'public' | 'private'>('public');
  const [creating, setCreating] = useState(false);

  const [publishTarget, setPublishTarget] = useState<AdminCmsPageDto | null>(null);
  const [publishing, setPublishing] = useState(false);

  const canEdit = hasPermission(PERMISSIONS.CMS_EDIT_DRAFT);
  const canPublish = hasPermission(PERMISSIONS.CMS_PUBLISH);
  const canDelete = hasPermission(PERMISSIONS.CMS_PAGES_DELETE);

  const loadPages = useCallback(async () => {
    setLoading(true);
    try {
      const api = createApiClient();
      const qs = statusFilter !== 'all' ? `?status=${encodeURIComponent(statusFilter)}` : '';
      const rows = await api.request<AdminCmsPageDto[]>(`/admin/cms/pages${qs}`);
      setPages(rows);
    } catch (err) {
      pushToast({
        title: 'Failed to load pages',
        message: err instanceof ApiClientError ? err.message : 'Unable to fetch pages',
        tone: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [statusFilter, pushToast]);

  useEffect(() => {
    void loadPages();
  }, [loadPages]);

  async function handleCreatePage(e: FormEvent) {
    e.preventDefault();
    setCreating(true);
    try {
      const api = createApiClient();
      const created = await api.request<AdminCmsPageDto>('/admin/cms/pages', {
        method: 'POST',
        body: JSON.stringify({
          title: newTitle.trim(),
          slug: toCleanSlug(newSlug || newTitle),
          pageHeading: newHeading.trim() || newTitle.trim(),
          subheading: newSubheading.trim() || undefined,
          template: 'standard',
          visibility: newVisibility,
          sections: [
            {
              sectionId: `intro-${Date.now().toString(36).slice(-4)}`,
              template: 'rich_text_section',
              variant: 'default',
              enabled: true,
              order: 1,
              backgroundStyle: 'white',
              content: {
                eyebrow: newTitle.trim(),
                heading: newHeading.trim() || newTitle.trim(),
                description: newSubheading.trim() || 'Managed content section.',
                paragraphs: [
                  'Configure additional blocks, headings, images, and specifications from the Visual Page Builder.',
                ],
              },
            },
          ],
          seo: {
            title: newTitle.trim(),
            description: newSubheading.trim() || undefined,
          },
        }),
      });
      pushToast({
        title: 'Draft page created',
        message: `/${created.slug} created as private draft.`,
        tone: 'success',
      });
      setCreateOpen(false);
      setNewTitle('');
      setNewSlug('');
      setNewHeading('');
      setNewSubheading('');
      await loadPages();
    } catch (err) {
      pushToast({
        title: 'Create page failed',
        message: err instanceof ApiClientError ? err.message : 'Check slug and fields',
        tone: 'error',
      });
    } finally {
      setCreating(false);
    }
  }

  async function handleDuplicate(pageId: string) {
    try {
      const api = createApiClient();
      const copy = await api.request<AdminCmsPageDto>(`/admin/cms/pages/${pageId}/duplicate`, {
        method: 'POST',
        body: '{}',
      });
      pushToast({
        title: 'Page duplicated',
        message: `Created draft copy /${copy.slug}`,
        tone: 'success',
      });
      await loadPages();
    } catch (err) {
      pushToast({
        title: 'Duplicate failed',
        message: err instanceof ApiClientError ? err.message : 'Unable to duplicate page',
        tone: 'error',
      });
    }
  }

  async function handleLifecycle(pageId: string, action: 'archive' | 'restore') {
    try {
      const api = createApiClient();
      await api.request(`/admin/cms/pages/${pageId}/${action}`, { method: 'POST', body: '{}' });
      pushToast({ title: `Page ${action}d`, tone: 'success' });
      await loadPages();
    } catch (err) {
      pushToast({
        title: `Failed to ${action} page`,
        message: err instanceof ApiClientError ? err.message : 'Action rejected',
        tone: 'error',
      });
    }
  }

  async function handleDelete(pageId: string, slug: string) {
    try {
      const api = createApiClient();
      await api.request(`/admin/cms/pages/${pageId}`, { method: 'DELETE' });
      pushToast({ title: `Deleted custom page /${slug}`, tone: 'info' });
      await loadPages();
    } catch (err) {
      pushToast({
        title: 'Delete failed',
        message: err instanceof ApiClientError ? err.message : 'Unable to delete page',
        tone: 'error',
      });
    }
  }

  async function handlePublishConfirm(changeSummary: string) {
    if (!publishTarget) return;
    setPublishing(true);
    try {
      const api = createApiClient();
      await api.request(`/admin/cms/pages/${publishTarget.id}/publish`, {
        method: 'POST',
        body: JSON.stringify({ changeSummary }),
      });
      pushToast({
        title: `Published ${publishTarget.title}`,
        message: 'Page is now live on the public website.',
        tone: 'success',
      });
      setPublishTarget(null);
      await loadPages();
    } catch (err) {
      pushToast({
        title: 'Publish failed',
        message: err instanceof ApiClientError ? err.message : 'Unable to publish page',
        tone: 'error',
      });
    } finally {
      setPublishing(false);
    }
  }

  const publicSiteOrigin =
    typeof window !== 'undefined'
      ? (process.env.NEXT_PUBLIC_FRONTEND_URL || 'http://localhost:3000').replace(/\/+$/, '')
      : 'http://localhost:3000';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-2xl font-bold text-jd-navy">Pages Manager</h1>
          <p className="mt-1 text-sm text-jd-ink/75">
            Create new public pages, edit all 12 core routes, duplicate layouts, control
            visibility, and manage Draft &rarr; Publish lifecycle.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-40"
          >
            <option value="all">All Statuses</option>
            <option value="published">Published</option>
            <option value="draft">Draft</option>
            <option value="archived">Archived</option>
          </Select>

          {canEdit ? (
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" />
              <span>Add Public Page</span>
            </Button>
          ) : null}
        </div>
      </div>

      {loading ? (
        <LoadingState label="Loading CMS pages..." />
      ) : pages.length === 0 ? (
        <EmptyState
          title="No pages found"
          description="Create a new page or change your status filter."
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {pages.map((p) => {
            const routePath = p.slug === 'home' ? '/' : `/${p.slug}`;
            return (
              <Card key={p.id}>
                <CardContent className="space-y-3 p-5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge
                          tone={
                            p.status === 'published'
                              ? 'success'
                              : p.status === 'archived'
                                ? 'neutral'
                                : 'warning'
                          }
                        >
                          {p.status}
                        </Badge>
                        {p.hasUnpublishedChanges ? (
                          <Badge tone="gold">Pending Publish</Badge>
                        ) : null}
                        {p.isSystemPage ? <Badge tone="blue">Core Route</Badge> : null}
                        {p.visibility === 'private' ? <Badge tone="danger">Private</Badge> : null}
                      </div>
                      <h2 className="mt-2 text-base font-bold text-jd-navy">{p.title}</h2>
                      <p className="font-mono text-xs text-jd-blue">{routePath}</p>
                    </div>

                    {p.status === 'published' && p.visibility === 'public' ? (
                      <a
                        href={`${publicSiteOrigin}${routePath}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-jd-blue hover:underline"
                      >
                        <span>View Live</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    ) : null}
                  </div>

                  <p className="line-clamp-1 text-xs text-jd-ink/80">
                    Heading: {p.draftMeta?.pageHeading || p.pageHeading}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {p.draftSections.length} draft section(s)
                    {p.publishedAt
                      ? ` • Published ${new Date(p.publishedAt).toLocaleDateString()}`
                      : ''}
                  </p>

                  <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                    <Link href={`/cms/pages/${p.id}`}>
                      <Button size="sm" variant="outline">
                        <Edit3 className="h-3.5 w-3.5" />
                        <span>Visual Builder</span>
                      </Button>
                    </Link>

                    {canEdit ? (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => void handleDuplicate(p.id)}
                      >
                        <Copy className="h-3.5 w-3.5" />
                        <span>Duplicate</span>
                      </Button>
                    ) : null}

                    {canPublish && p.hasUnpublishedChanges && p.status !== 'archived' ? (
                      <Button size="sm" onClick={() => setPublishTarget(p)}>
                        <Rocket className="h-3.5 w-3.5" />
                        <span>Publish</span>
                      </Button>
                    ) : null}

                    {canPublish && !p.isSystemPage && p.status !== 'archived' ? (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => void handleLifecycle(p.id, 'archive')}
                      >
                        <Archive className="h-3.5 w-3.5" />
                        <span>Archive</span>
                      </Button>
                    ) : null}

                    {canPublish && p.status === 'archived' ? (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => void handleLifecycle(p.id, 'restore')}
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>Restore</span>
                      </Button>
                    ) : null}

                    {canDelete && !p.isSystemPage ? (
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() => void handleDelete(p.id, p.slug)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    ) : null}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Add Page Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Add New Public Page"
        description="New pages start in private Draft state until explicitly published."
      >
        <form onSubmit={handleCreatePage} className="space-y-4">
          <FormField id="new-pg-title" label="Page Title" required>
            <Input
              id="new-pg-title"
              required
              value={newTitle}
              onChange={(e) => {
                setNewTitle(e.target.value);
                setNewSlug(toCleanSlug(e.target.value));
                if (!newHeading) setNewHeading(e.target.value);
              }}
              placeholder="e.g. Pre-Shipment Quality Protocol"
            />
          </FormField>

          <FormField id="new-pg-slug" label="URL Slug" required hint="Accessible at /your-slug after publishing">
            <Input
              id="new-pg-slug"
              required
              value={newSlug}
              onChange={(e) => setNewSlug(toCleanSlug(e.target.value))}
              placeholder="quality-protocol"
            />
          </FormField>

          <FormField id="new-pg-heading" label="Primary Heading (H1)" required>
            <Input
              id="new-pg-heading"
              required
              value={newHeading}
              onChange={(e) => setNewHeading(e.target.value)}
            />
          </FormField>

          <FormField id="new-pg-sub" label="Banner Description">
            <Textarea
              id="new-pg-sub"
              rows={2}
              value={newSubheading}
              onChange={(e) => setNewSubheading(e.target.value)}
            />
          </FormField>

          <FormField id="new-pg-vis" label="Visibility">
            <Select
              id="new-pg-vis"
              value={newVisibility}
              onChange={(e) => setNewVisibility(e.target.value as 'public' | 'private')}
            >
              <option value="public">Public (accessible on publish)</option>
              <option value="private">Private</option>
            </Select>
          </FormField>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={creating}>
              {creating ? 'Creating...' : 'Create Draft Page'}
            </Button>
          </div>
        </form>
      </Modal>

      <PublishConfirmModal
        open={publishTarget !== null}
        onClose={() => setPublishTarget(null)}
        submitting={publishing}
        defaultSummary={publishTarget ? `Publish ${publishTarget.title} live` : 'Publish page'}
        onConfirm={handlePublishConfirm}
      />
    </div>
  );
}
