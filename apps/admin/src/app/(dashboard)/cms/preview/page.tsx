'use client';

import { useCallback, useEffect, useState } from 'react';
import { ExternalLink, Eye, Monitor, RefreshCw, Smartphone, Tablet } from 'lucide-react';
import { createApiClient, ApiClientError } from '@jd/api-client';
import { Button, Card, CardContent, LoadingState, Select, useToast } from '@jd/ui';
import type { AdminCmsPageDto } from '@/lib/cms-types';

export default function PreviewWebsitePage() {
  const { pushToast } = useToast();
  const [pages, setPages] = useState<AdminCmsPageDto[]>([]);
  const [selectedSlug, setSelectedSlug] = useState('home');
  const [previewUrl, setPreviewUrl] = useState('');
  const [device, setDevice] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const [loading, setLoading] = useState(true);

  const generatePreview = useCallback(
    async (slug: string) => {
      try {
        const api = createApiClient();
        const res = await api.request<{ previewUrl: string }>('/admin/cms/preview-token', {
          method: 'POST',
          body: JSON.stringify({ pageSlug: slug }),
        });
        setPreviewUrl(res.previewUrl);
      } catch (err) {
        pushToast({
          title: 'Failed to create preview session',
          message: err instanceof ApiClientError ? err.message : 'Unable to generate token',
          tone: 'error',
        });
      }
    },
    [pushToast],
  );

  useEffect(() => {
    async function init() {
      setLoading(true);
      try {
        const api = createApiClient();
        const rows = await api.request<AdminCmsPageDto[]>('/admin/cms/pages');
        setPages(rows);
        await generatePreview('home');
      } finally {
        setLoading(false);
      }
    }
    void init();
  }, [generatePreview]);

  if (loading) {
    return <LoadingState label="Initializing secure website preview..." />;
  }

  const frameWidth =
    device === 'mobile' ? 'w-[390px]' : device === 'tablet' ? 'w-[780px]' : 'w-full';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-2xl font-bold text-jd-navy">Preview Website (Private Draft Mode)</h1>
          <p className="mt-1 text-sm text-jd-ink/75">
            Inspect unpublished drafts with short-lived security tokens without modifying the live
            public website.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={selectedSlug}
            onChange={(e) => {
              const slug = e.target.value;
              setSelectedSlug(slug);
              void generatePreview(slug);
            }}
            className="w-56"
          >
            {pages.map((p) => (
              <option key={p.id} value={p.slug}>
                {p.title} (/{p.slug === 'home' ? '' : p.slug})
              </option>
            ))}
          </Select>

          <Button
            size="sm"
            variant={device === 'desktop' ? 'primary' : 'outline'}
            onClick={() => setDevice('desktop')}
          >
            <Monitor className="h-3.5 w-3.5" />
          </Button>
          <Button
            size="sm"
            variant={device === 'tablet' ? 'primary' : 'outline'}
            onClick={() => setDevice('tablet')}
          >
            <Tablet className="h-3.5 w-3.5" />
          </Button>
          <Button
            size="sm"
            variant={device === 'mobile' ? 'primary' : 'outline'}
            onClick={() => setDevice('mobile')}
          >
            <Smartphone className="h-3.5 w-3.5" />
          </Button>

          <Button
            size="sm"
            variant="outline"
            onClick={() => void generatePreview(selectedSlug)}
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Reload</span>
          </Button>

          {previewUrl ? (
            <a href={previewUrl} target="_blank" rel="noopener noreferrer">
              <Button size="sm">
                <ExternalLink className="h-3.5 w-3.5" />
                <span>Open New Tab</span>
              </Button>
            </a>
          ) : null}
        </div>
      </div>

      <Card>
        <CardContent className="bg-jd-bg p-4">
          {previewUrl ? (
            <div className={`mx-auto overflow-hidden rounded-lg border border-slate-300 bg-white shadow-card transition-all ${frameWidth}`}>
              <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
                <span className="inline-flex items-center gap-1.5 font-medium text-jd-navy">
                  <Eye className="h-3.5 w-3.5 text-jd-blue" />
                  Draft Token Active
                </span>
                <span className="truncate font-mono text-[11px]">{previewUrl}</span>
              </div>
              <iframe
                key={previewUrl}
                src={previewUrl}
                title="JD Enterprises Draft Preview"
                className="h-[680px] w-full bg-white"
              />
            </div>
          ) : (
            <p className="p-8 text-center text-sm text-jd-ink/75">
              Unable to load preview frame. Ensure your role has cms:preview permissions.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
