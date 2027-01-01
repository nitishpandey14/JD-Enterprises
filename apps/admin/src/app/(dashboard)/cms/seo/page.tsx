'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Edit3, Image as ImageIcon, Rocket } from 'lucide-react';
import { createApiClient, ApiClientError } from '@jd/api-client';
import { PERMISSIONS } from '@jd/shared';
import {
  Badge,
  Button,
  Card,
  CardContent,
  FormField,
  Input,
  LoadingState,
  Modal,
  Textarea,
  useToast,
} from '@jd/ui';
import { useAdminAuth } from '@/lib/auth-context';
import type { AdminCmsPageDto } from '@/lib/cms-types';
import { MediaPickerModal } from '@/components/cms/MediaPickerModal';

export default function SeoManagerPage() {
  const { hasPermission } = useAdminAuth();
  const { pushToast } = useToast();

  const [pages, setPages] = useState<AdminCmsPageDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<AdminCmsPageDto | null>(null);
  const [seoTitle, setSeoTitle] = useState('');
  const [seoDescription, setSeoDescription] = useState('');
  const [ogImageUrl, setOgImageUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [mediaOpen, setMediaOpen] = useState(false);

  const canEditSeo =
    hasPermission(PERMISSIONS.CMS_SEO_WRITE) || hasPermission(PERMISSIONS.CMS_EDIT_DRAFT);
  const canPublish = hasPermission(PERMISSIONS.CMS_PUBLISH);

  const loadPages = useCallback(async () => {
    setLoading(true);
    try {
      const api = createApiClient();
      const rows = await api.request<AdminCmsPageDto[]>('/admin/cms/pages');
      setPages(rows);
    } catch (err) {
      pushToast({
        title: 'Failed to load SEO inventory',
        message: err instanceof ApiClientError ? err.message : 'Unable to fetch pages',
        tone: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [pushToast]);

  useEffect(() => {
    void loadPages();
  }, [loadPages]);

  function openEditor(page: AdminCmsPageDto) {
    setEditing(page);
    setSeoTitle(page.draftMeta?.seo?.title ?? page.seo?.title ?? '');
    setSeoDescription(page.draftMeta?.seo?.description ?? page.seo?.description ?? '');
    setOgImageUrl(page.draftMeta?.seo?.ogImageUrl ?? page.seo?.ogImageUrl ?? '');
  }

  async function handleSaveSeo(e: FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    try {
      const api = createApiClient();
      await api.request(`/admin/cms/pages/${editing.id}/draft`, {
        method: 'PATCH',
        body: JSON.stringify({
          seo: {
            title: seoTitle.trim() || undefined,
            description: seoDescription.trim() || undefined,
            ogImageUrl: ogImageUrl.trim() || undefined,
          },
        }),
      });
      pushToast({
        title: 'SEO metadata saved to draft',
        message: `Updated SEO fields for ${editing.title}.`,
        tone: 'success',
      });
      setEditing(null);
      await loadPages();
    } catch (err) {
      pushToast({
        title: 'SEO update failed',
        message: err instanceof ApiClientError ? err.message : 'Unable to save SEO metadata',
        tone: 'error',
      });
    } finally {
      setSaving(false);
    }
  }

  async function handlePublishPage(page: AdminCmsPageDto) {
    try {
      const api = createApiClient();
      await api.request(`/admin/cms/pages/${page.id}/publish`, {
        method: 'POST',
        body: JSON.stringify({ changeSummary: `Updated SEO metadata for ${page.title}` }),
      });
      pushToast({ title: `Published SEO updates for ${page.title}`, tone: 'success' });
      await loadPages();
    } catch (err) {
      pushToast({
        title: 'Publish failed',
        message: err instanceof ApiClientError ? err.message : 'Unable to publish',
        tone: 'error',
      });
    }
  }

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-4">
        <h1 className="text-2xl font-bold text-jd-navy">SEO Manager</h1>
        <p className="mt-1 text-sm text-jd-ink/75">
          Audit and configure meta titles, descriptions, and Open Graph share images across every
          public website route.
        </p>
      </div>

      {loading ? (
        <LoadingState label="Loading SEO metadata..." />
      ) : (
        <div className="space-y-3">
          {pages.map((p) => {
            const draftSeo = p.draftMeta?.seo ?? p.seo;
            return (
              <Card key={p.id}>
                <CardContent className="flex flex-wrap items-center justify-between gap-4 p-4">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-jd-navy">{p.title}</span>
                      <span className="font-mono text-xs text-jd-blue">
                        /{p.slug === 'home' ? '' : p.slug}
                      </span>
                      <Badge tone={draftSeo?.title ? 'success' : 'warning'}>
                        {draftSeo?.title ? 'Meta Title Set' : 'Using Default Title'}
                      </Badge>
                      {p.hasUnpublishedChanges ? <Badge tone="gold">Pending Publish</Badge> : null}
                    </div>
                    <p className="truncate text-xs text-jd-ink">
                      <strong>Title:</strong> {draftSeo?.title || '(Inherits page title)'}
                    </p>
                    <p className="truncate text-xs text-jd-ink/75">
                      <strong>Description:</strong>{' '}
                      {draftSeo?.description || '(Inherits subheading)'}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    {canEditSeo ? (
                      <Button size="sm" variant="outline" onClick={() => openEditor(p)}>
                        <Edit3 className="h-3.5 w-3.5" />
                        <span>Edit SEO</span>
                      </Button>
                    ) : null}
                    {canPublish && p.hasUnpublishedChanges ? (
                      <Button size="sm" onClick={() => void handlePublishPage(p)}>
                        <Rocket className="h-3.5 w-3.5" />
                        <span>Publish</span>
                      </Button>
                    ) : null}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Modal
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={`Edit SEO: ${editing?.title ?? ''}`}
      >
        <form onSubmit={handleSaveSeo} className="space-y-4">
          <FormField id="seo-m-title" label="Meta Title" hint="Recommended 50–65 characters">
            <Input
              id="seo-m-title"
              value={seoTitle}
              onChange={(e) => setSeoTitle(e.target.value)}
            />
          </FormField>
          <FormField
            id="seo-m-desc"
            label="Meta Description"
            hint="Recommended 120–160 characters"
          >
            <Textarea
              id="seo-m-desc"
              rows={3}
              value={seoDescription}
              onChange={(e) => setSeoDescription(e.target.value)}
            />
          </FormField>
          <FormField id="seo-m-og" label="Open Graph Image URL">
            <div className="flex gap-2">
              <Input
                id="seo-m-og"
                value={ogImageUrl}
                onChange={(e) => setOgImageUrl(e.target.value)}
              />
              <Button variant="outline" onClick={() => setMediaOpen(true)}>
                <ImageIcon className="h-4 w-4" />
              </Button>
            </div>
          </FormField>

          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setEditing(null)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving...' : 'Save Draft SEO'}
            </Button>
          </div>
        </form>
      </Modal>

      <MediaPickerModal
        open={mediaOpen}
        onClose={() => setMediaOpen(false)}
        folderHint="seo"
        onSelect={(asset) => setOgImageUrl(asset.publicUrl)}
      />
    </div>
  );
}
