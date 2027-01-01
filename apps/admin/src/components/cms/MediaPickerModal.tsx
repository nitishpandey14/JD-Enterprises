'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Check, Search, Upload } from 'lucide-react';
import { createApiClient, ApiClientError } from '@jd/api-client';
import { PERMISSIONS } from '@jd/shared';
import {
  Badge,
  Button,
  EmptyState,
  Input,
  LoadingState,
  Modal,
  useToast,
} from '@jd/ui';
import { useAdminAuth } from '@/lib/auth-context';
import type { AdminMediaAssetDto } from '@/lib/cms-types';

interface MediaPickerModalProps {
  open: boolean;
  onClose: () => void;
  onSelect: (asset: AdminMediaAssetDto) => void;
  folderHint?: string;
}

export function MediaPickerModal({
  open,
  onClose,
  onSelect,
  folderHint = 'cms',
}: MediaPickerModalProps) {
  const { hasPermission } = useAdminAuth();
  const { pushToast } = useToast();
  const [assets, setAssets] = useState<AdminMediaAssetDto[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadAlt, setUploadAlt] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  const loadAssets = useCallback(async () => {
    setLoading(true);
    try {
      const api = createApiClient();
      const qs = new URLSearchParams({ limit: '50' });
      if (search.trim()) qs.set('search', search.trim());
      const rows = await api.request<AdminMediaAssetDto[]>(`/admin/media?${qs.toString()}`);
      setAssets(rows);
    } catch (err) {
      pushToast({
        title: 'Failed to load media library',
        message: err instanceof ApiClientError ? err.message : 'Network error',
        tone: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [search, pushToast]);

  useEffect(() => {
    if (open) {
      void loadAssets();
    }
  }, [open, loadAssets]);

  async function handleQuickUpload(e: FormEvent) {
    e.preventDefault();
    if (!selectedFile) return;
    setUploading(true);
    try {
      const api = createApiClient();
      const fd = new FormData();
      fd.append('file', selectedFile);
      fd.append('folder', folderHint);
      if (uploadTitle.trim()) fd.append('title', uploadTitle.trim());
      if (uploadAlt.trim()) fd.append('altText', uploadAlt.trim());

      const uploaded = await api.request<AdminMediaAssetDto>('/admin/media/upload', {
        method: 'POST',
        body: fd,
      });
      pushToast({
        title: 'Image uploaded',
        message: `${uploaded.title} saved to Media Library`,
        tone: 'success',
      });
      setSelectedFile(null);
      setUploadTitle('');
      setUploadAlt('');
      onSelect(uploaded);
      onClose();
    } catch (err) {
      pushToast({
        title: 'Upload failed',
        message: err instanceof ApiClientError ? err.message : 'Unable to upload image',
        tone: 'error',
      });
    } finally {
      setUploading(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Select Media Asset"
      description="Choose an existing image from the JD Enterprises Media Library or upload a verified JPEG, PNG, WEBP, or ICO file."
      className="max-w-4xl"
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter assets by title, alt text, tag..."
              className="pl-9"
            />
          </div>
          <Button variant="outline" size="sm" onClick={() => void loadAssets()}>
            Refresh
          </Button>
        </div>

        {hasPermission(PERMISSIONS.MEDIA_WRITE) ? (
          <form
            onSubmit={handleQuickUpload}
            className="grid gap-3 rounded-lg border border-jd-blue/25 bg-jd-bg p-3.5 sm:grid-cols-12 sm:items-end"
          >
            <div className="sm:col-span-4">
              <label className="mb-1 block text-xs font-semibold text-jd-navy">
                Upload New Image (max 5MB)
              </label>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif,image/x-icon"
                onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
                className="block w-full text-xs text-jd-ink file:mr-2 file:rounded file:border-0 file:bg-jd-navy file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="mb-1 block text-xs font-semibold text-jd-navy">Title</label>
              <Input
                value={uploadTitle}
                onChange={(e) => setUploadTitle(e.target.value)}
                placeholder="Hero Grain Visual"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="mb-1 block text-xs font-semibold text-jd-navy">Alt Text</label>
              <Input
                value={uploadAlt}
                onChange={(e) => setUploadAlt(e.target.value)}
                placeholder="Descriptive alt text"
              />
            </div>
            <div className="sm:col-span-2">
              <Button
                type="submit"
                size="sm"
                className="w-full"
                disabled={!selectedFile || uploading}
              >
                <Upload className="h-3.5 w-3.5" />
                <span>{uploading ? 'Uploading...' : 'Upload & Use'}</span>
              </Button>
            </div>
          </form>
        ) : null}

        {loading ? (
          <LoadingState label="Loading media library..." />
        ) : assets.length === 0 ? (
          <EmptyState
            title="No matching assets"
            description="Upload an image above or adjust your search query."
          />
        ) : (
          <div className="grid max-h-[380px] gap-3 overflow-y-auto pr-1 sm:grid-cols-3 md:grid-cols-4">
            {assets.map((asset) => (
              <button
                key={asset.id}
                type="button"
                onClick={() => {
                  onSelect(asset);
                  onClose();
                }}
                className="group overflow-hidden rounded-lg border border-slate-200 bg-white text-left transition-all hover:border-jd-blue hover:shadow-card"
              >
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-slate-100">
                  <img
                    src={asset.publicUrl}
                    alt={asset.altText}
                    className="h-full w-full object-cover"
                  />
                  <span className="absolute right-2 top-2 hidden rounded-full bg-jd-blue p-1 text-white group-hover:block">
                    <Check className="h-3.5 w-3.5" />
                  </span>
                </div>
                <div className="space-y-1 p-2.5">
                  <p className="truncate text-xs font-semibold text-jd-navy">{asset.title}</p>
                  <div className="flex items-center justify-between text-[10px] text-slate-500">
                    <Badge tone="neutral">{asset.folder}</Badge>
                    <span>{(asset.sizeBytes / 1024).toFixed(0)} KB</span>
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </Modal>
  );
}
