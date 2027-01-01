'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Edit3, RefreshCw, Search, Trash2, Upload } from 'lucide-react';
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
  useToast,
} from '@jd/ui';
import { useAdminAuth } from '@/lib/auth-context';
import type { AdminMediaAssetDto } from '@/lib/cms-types';

export default function MediaLibraryPage() {
  const { hasPermission } = useAdminAuth();
  const { pushToast } = useToast();

  const [assets, setAssets] = useState<AdminMediaAssetDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [folderFilter, setFolderFilter] = useState('all');

  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadAlt, setUploadAlt] = useState('');
  const [uploadFolder, setUploadFolder] = useState('cms');
  const [uploadTags, setUploadTags] = useState('');
  const [uploading, setUploading] = useState(false);

  const [editing, setEditing] = useState<AdminMediaAssetDto | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editAlt, setEditAlt] = useState('');
  const [editFolder, setEditFolder] = useState('');
  const [editTags, setEditTags] = useState('');

  const [replaceTarget, setReplaceTarget] = useState<AdminMediaAssetDto | null>(null);
  const [replaceFile, setReplaceFile] = useState<File | null>(null);
  const [replacing, setReplacing] = useState(false);

  const canWrite = hasPermission(PERMISSIONS.MEDIA_WRITE);
  const canDelete = hasPermission(PERMISSIONS.MEDIA_DELETE);

  const loadAssets = useCallback(async () => {
    setLoading(true);
    try {
      const api = createApiClient();
      const qs = new URLSearchParams({ limit: '80' });
      if (search.trim()) qs.set('search', search.trim());
      if (folderFilter !== 'all') qs.set('folder', folderFilter);
      const rows = await api.request<AdminMediaAssetDto[]>(`/admin/media?${qs.toString()}`);
      setAssets(rows);
    } catch (err) {
      pushToast({
        title: 'Failed to load Media Library',
        message: err instanceof ApiClientError ? err.message : 'Unable to fetch assets',
        tone: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [search, folderFilter, pushToast]);

  useEffect(() => {
    void loadAssets();
  }, [loadAssets]);

  async function handleUpload(e: FormEvent) {
    e.preventDefault();
    if (!uploadFile) return;
    setUploading(true);
    try {
      const api = createApiClient();
      const fd = new FormData();
      fd.append('file', uploadFile);
      fd.append('folder', uploadFolder);
      if (uploadTitle.trim()) fd.append('title', uploadTitle.trim());
      if (uploadAlt.trim()) fd.append('altText', uploadAlt.trim());
      if (uploadTags.trim()) fd.append('tags', uploadTags.trim());

      const created = await api.request<AdminMediaAssetDto>('/admin/media/upload', {
        method: 'POST',
        body: fd,
      });
      pushToast({
        title: 'Asset uploaded',
        message: `${created.title} (${created.storageDriver})`,
        tone: 'success',
      });
      setUploadFile(null);
      setUploadTitle('');
      setUploadAlt('');
      setUploadTags('');
      await loadAssets();
    } catch (err) {
      pushToast({
        title: 'Upload failed',
        message: err instanceof ApiClientError ? err.message : 'Invalid file or size > 5MB',
        tone: 'error',
      });
    } finally {
      setUploading(false);
    }
  }

  async function handleSaveMeta(e: FormEvent) {
    e.preventDefault();
    if (!editing) return;
    try {
      const api = createApiClient();
      await api.request(`/admin/media/${editing.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          title: editTitle.trim(),
          altText: editAlt.trim(),
          folder: editFolder.trim() || 'cms',
          tags: editTags
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean),
        }),
      });
      pushToast({ title: 'Media metadata updated', tone: 'success' });
      setEditing(null);
      await loadAssets();
    } catch (err) {
      pushToast({
        title: 'Update failed',
        message: err instanceof ApiClientError ? err.message : 'Unable to update asset',
        tone: 'error',
      });
    }
  }

  async function handleReplace(e: FormEvent) {
    e.preventDefault();
    if (!replaceTarget || !replaceFile) return;
    setReplacing(true);
    try {
      const api = createApiClient();
      const fd = new FormData();
      fd.append('file', replaceFile);
      await api.request(`/admin/media/${replaceTarget.id}/replace`, {
        method: 'POST',
        body: fd,
      });
      pushToast({
        title: 'Image replaced in-place',
        message: 'Public references updated automatically.',
        tone: 'success',
      });
      setReplaceTarget(null);
      setReplaceFile(null);
      await loadAssets();
    } catch (err) {
      pushToast({
        title: 'Replace failed',
        message: err instanceof ApiClientError ? err.message : 'Unable to replace image',
        tone: 'error',
      });
    } finally {
      setReplacing(false);
    }
  }

  async function handleDelete(asset: AdminMediaAssetDto) {
    try {
      const api = createApiClient();
      await api.request(`/admin/media/${asset.id}`, { method: 'DELETE' });
      pushToast({ title: 'Asset deleted safely', tone: 'info' });
      await loadAssets();
    } catch (err) {
      pushToast({
        title: 'Safe delete blocked',
        message:
          err instanceof ApiClientError
            ? err.message
            : 'Unable to delete referenced asset',
        tone: 'error',
      });
    }
  }

  const folderOptions = Array.from(
    new Set(['cms', 'hero', 'products', 'pages', 'branding', ...assets.map((a) => a.folder)]),
  );

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-4">
        <h1 className="text-2xl font-bold text-jd-navy">Media Library</h1>
        <p className="mt-1 text-sm text-jd-ink/75">
          Central Cloudflare R2 / local asset registry with image preview, alt-text SEO, file
          replacement, usage reference tracking, and safe deletion protection.
        </p>
      </div>

      {canWrite ? (
        <Card>
          <CardContent className="p-5">
            <form onSubmit={handleUpload} className="grid gap-3 sm:grid-cols-12 sm:items-end">
              <div className="sm:col-span-3">
                <FormField id="ml-file" label="Upload Image (max 5MB)" required>
                  <input
                    id="ml-file"
                    type="file"
                    required
                    accept="image/jpeg,image/png,image/webp,image/gif,image/x-icon"
                    onChange={(e) => setUploadFile(e.target.files?.[0] ?? null)}
                    className="block w-full text-xs text-jd-ink file:mr-2 file:rounded file:border-0 file:bg-jd-navy file:px-3 file:py-2 file:text-xs file:font-semibold file:text-white"
                  />
                </FormField>
              </div>
              <div className="sm:col-span-2">
                <FormField id="ml-title" label="Asset Title">
                  <Input
                    id="ml-title"
                    value={uploadTitle}
                    onChange={(e) => setUploadTitle(e.target.value)}
                    placeholder="Rice Bag Photo"
                  />
                </FormField>
              </div>
              <div className="sm:col-span-3">
                <FormField id="ml-alt" label="Alt Text">
                  <Input
                    id="ml-alt"
                    value={uploadAlt}
                    onChange={(e) => setUploadAlt(e.target.value)}
                    placeholder="Accessible description"
                  />
                </FormField>
              </div>
              <div className="sm:col-span-2">
                <FormField id="ml-folder" label="Folder">
                  <Select
                    id="ml-folder"
                    value={uploadFolder}
                    onChange={(e) => setUploadFolder(e.target.value)}
                  >
                    <option value="cms">cms</option>
                    <option value="hero">hero</option>
                    <option value="products">products</option>
                    <option value="pages">pages</option>
                    <option value="branding">branding</option>
                  </Select>
                </FormField>
              </div>
              <div className="sm:col-span-2">
                <Button type="submit" disabled={!uploadFile || uploading} className="w-full">
                  <Upload className="h-4 w-4" />
                  <span>{uploading ? 'Uploading...' : 'Upload'}</span>
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 bg-white p-4">
        <div className="relative min-w-[200px] flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by title, alt text, tag..."
            className="pl-9"
          />
        </div>
        <Select
          value={folderFilter}
          onChange={(e) => setFolderFilter(e.target.value)}
          className="w-44"
        >
          <option value="all">All Folders</option>
          {folderOptions.map((f) => (
            <option key={f} value={f}>
              {f}
            </option>
          ))}
        </Select>
      </div>

      {loading ? (
        <LoadingState label="Loading Media Library assets..." />
      ) : assets.length === 0 ? (
        <EmptyState
          title="No media assets found"
          description="Upload an image above or clear active filters."
        />
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {assets.map((asset) => {
            const inUseCount = asset.usageReferences.length;
            return (
              <Card key={asset.id} className="overflow-hidden">
                <div className="aspect-[16/10] w-full bg-slate-100">
                  <img
                    src={asset.publicUrl}
                    alt={asset.altText}
                    className="h-full w-full object-cover"
                  />
                </div>
                <CardContent className="space-y-3 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <Badge tone="blue">{asset.folder}</Badge>
                    <Badge tone={inUseCount > 0 ? 'gold' : 'neutral'}>
                      {inUseCount > 0 ? `Used in ${inUseCount} place(s)` : 'Unused'}
                    </Badge>
                  </div>

                  <div>
                    <h3 className="truncate text-sm font-bold text-jd-navy">{asset.title}</h3>
                    <p className="truncate text-xs text-jd-ink/75">Alt: {asset.altText}</p>
                    <p className="mt-1 font-mono text-[11px] text-slate-500">
                      {asset.mimeType} &bull; {(asset.sizeBytes / 1024).toFixed(1)} KB &bull;{' '}
                      {asset.storageDriver.toUpperCase()}
                    </p>
                  </div>

                  {inUseCount > 0 ? (
                    <div className="rounded bg-jd-bg p-2 text-[11px] text-jd-ink/80">
                      <span className="font-semibold text-jd-navy">Referenced by: </span>
                      {asset.usageReferences.map((r) => r.label).join(', ')}
                    </div>
                  ) : null}

                  <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                    {canWrite ? (
                      <>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setEditing(asset);
                            setEditTitle(asset.title);
                            setEditAlt(asset.altText);
                            setEditFolder(asset.folder);
                            setEditTags(asset.tags.join(', '));
                          }}
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          <span>Metadata</span>
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setReplaceTarget(asset);
                            setReplaceFile(null);
                          }}
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          <span>Replace</span>
                        </Button>
                      </>
                    ) : null}

                    {canDelete ? (
                      <Button
                        size="sm"
                        variant={inUseCount > 0 ? 'outline' : 'danger'}
                        onClick={() => void handleDelete(asset)}
                        title={
                          inUseCount > 0
                            ? 'Safe delete blocks removing assets still in use'
                            : 'Delete unused media asset'
                        }
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>{inUseCount > 0 ? 'In Use' : 'Delete'}</span>
                      </Button>
                    ) : null}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Edit Metadata Modal */}
      <Modal
        open={editing !== null}
        onClose={() => setEditing(null)}
        title="Edit Media Metadata"
      >
        <form onSubmit={handleSaveMeta} className="space-y-4">
          <FormField id="ed-title" label="Title" required>
            <Input
              id="ed-title"
              required
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
            />
          </FormField>
          <FormField id="ed-alt" label="SEO Alt Text" required>
            <Input
              id="ed-alt"
              required
              value={editAlt}
              onChange={(e) => setEditAlt(e.target.value)}
            />
          </FormField>
          <FormField id="ed-folder" label="Folder">
            <Input
              id="ed-folder"
              value={editFolder}
              onChange={(e) => setEditFolder(e.target.value)}
            />
          </FormField>
          <FormField id="ed-tags" label="Tags (comma-separated)">
            <Input
              id="ed-tags"
              value={editTags}
              onChange={(e) => setEditTags(e.target.value)}
            />
          </FormField>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setEditing(null)}>
              Cancel
            </Button>
            <Button type="submit">Save Metadata</Button>
          </div>
        </form>
      </Modal>

      {/* Replace File Modal */}
      <Modal
        open={replaceTarget !== null}
        onClose={() => setReplaceTarget(null)}
        title={`Replace Image: ${replaceTarget?.title ?? ''}`}
        description="Uploads a verified image to replace this asset across connected references cleanly."
      >
        <form onSubmit={handleReplace} className="space-y-4">
          <input
            type="file"
            required
            accept="image/jpeg,image/png,image/webp,image/gif,image/x-icon"
            onChange={(e) => setReplaceFile(e.target.files?.[0] ?? null)}
            className="block w-full text-xs text-jd-ink file:mr-2 file:rounded file:border-0 file:bg-jd-navy file:px-3 file:py-2 file:text-xs file:font-semibold file:text-white"
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setReplaceTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" disabled={!replaceFile || replacing}>
              {replacing ? 'Replacing...' : 'Replace Image'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
