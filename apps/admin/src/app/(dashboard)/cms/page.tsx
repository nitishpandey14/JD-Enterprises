'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Eye,
  FileText,
  Globe,
  HelpCircle,
  History,
  Image as ImageIcon,
  Layers,
  Navigation,
  Package,
  Palette,
  PanelBottom,
  PanelTop,
  Phone,
  Rocket,
  Search,
  Sliders,
  Sparkles,
} from 'lucide-react';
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

export default function CmsOverviewPage() {
  const { hasPermission } = useAdminAuth();
  const { pushToast } = useToast();
  const [data, setData] = useState<AdminCmsOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [publishOpen, setPublishOpen] = useState(false);
  const [publishing, setPublishing] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const api = createApiClient();
      const res = await api.request<AdminCmsOverviewResponse>('/admin/cms/overview');
      setData(res);
    } catch (err) {
      pushToast({
        title: 'Failed to load CMS overview',
        message: err instanceof ApiClientError ? err.message : 'Unable to fetch overview metrics',
        tone: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [pushToast]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handlePublishAll(changeSummary: string) {
    setPublishing(true);
    try {
      const api = createApiClient();
      const res = await api.request<{ publishedCount: number }>('/admin/cms/publish-all', {
        method: 'POST',
        body: JSON.stringify({ changeSummary }),
      });
      setPublishOpen(false);
      pushToast({
        title: 'Website published',
        message: `Published ${res.publishedCount} pending item(s) live.`,
        tone: 'success',
      });
      await load();
    } catch (err) {
      pushToast({
        title: 'Publish failed',
        message: err instanceof ApiClientError ? err.message : 'Unable to publish changes',
        tone: 'error',
      });
    } finally {
      setPublishing(false);
    }
  }

  if (loading) {
    return <LoadingState label="Loading Website Management overview..." />;
  }

  const stats = data?.stats;
  const pendingItems = data?.pendingItems ?? [];

  const quickLinks = [
    { label: 'Homepage Builder', desc: 'Visual drag-and-drop homepage sections & CTA', href: '/cms/homepage', icon: Sparkles },
    { label: 'Pages Manager', desc: 'Manage all 12 core routes & custom pages', href: '/cms/pages', icon: FileText },
    { label: 'Header Manager', desc: 'Logo placement, CTA button & contact bar', href: '/cms/header', icon: PanelTop },
    { label: 'Footer Manager', desc: 'Footer description, quick links & copyright', href: '/cms/footer', icon: PanelBottom },
    { label: 'Navigation Manager', desc: 'Top navigation bar & product dropdowns', href: '/cms/navigation', icon: Navigation },
    { label: 'Hero Slider Manager', desc: 'Hero slides, desktop & mobile visuals', href: '/cms/hero-slider', icon: Sliders },
    { label: 'Section Manager', desc: 'Cross-page layout blocks & variants', href: '/cms/sections', icon: Layers },
    { label: 'Product Content', desc: 'Rice, Soybean & custom commodity catalogue', href: '/cms/products', icon: Package },
    { label: 'Media Library', desc: 'R2/local image uploads, replacement & safe delete', href: '/cms/media', icon: ImageIcon },
    { label: 'Theme & Branding', desc: 'JD Blue/Navy/Gold palette & typography reset', href: '/cms/theme', icon: Palette },
    { label: 'SEO Manager', desc: 'Page meta titles, descriptions & OG tags', href: '/cms/seo', icon: Search },
    { label: 'Contact & Social', desc: 'Bhopal trade desk email, phone & social links', href: '/cms/contact', icon: Phone },
    { label: 'FAQ Manager', desc: 'Buyer questions published on the website', href: '/cms/faqs', icon: HelpCircle },
    { label: 'Preview Website', desc: 'Tokenized private draft preview across devices', href: '/cms/preview', icon: Eye },
    { label: 'Publish Management', desc: 'Review draft delta & push updates live', href: '/cms/publish', icon: Rocket },
    { label: 'Version History', desc: 'Audit published versions & rollback safely', href: '/cms/versions', icon: History },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-2xl font-bold text-jd-navy">Website Management Overview</h1>
          <p className="mt-1 text-sm text-jd-ink/75">
            Central control plane for all public website pages, navigation, commodities, media,
            branding, previews, publishing, and version rollback.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link href="/cms/preview">
            <Button variant="outline" size="sm">
              <Eye className="h-4 w-4" />
              <span>Preview Drafts</span>
            </Button>
          </Link>
          {hasPermission(PERMISSIONS.CMS_PUBLISH) && pendingItems.length > 0 ? (
            <Button size="sm" onClick={() => setPublishOpen(true)}>
              <Rocket className="h-4 w-4" />
              <span>Publish All Pending ({pendingItems.length})</span>
            </Button>
          ) : null}
        </div>
      </div>

      {/* Metrics */}
      {stats ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <Card>
            <CardContent className="p-4">
              <p className="text-xs font-semibold text-jd-ink/70 uppercase">Published Pages</p>
              <p className="mt-1 text-2xl font-bold text-jd-navy">
                {stats.publishedPages} / {stats.totalPages}
              </p>
              <p className="mt-1 text-xs text-slate-500">{stats.draftPages} drafts</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-xs font-semibold text-jd-ink/70 uppercase">Pending Publishes</p>
              <p className="mt-1 text-2xl font-bold text-jd-gold">
                {stats.unpublishedChangesCount}
              </p>
              <p className="mt-1 text-xs text-slate-500">Global: {stats.settingsStatus}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-xs font-semibold text-jd-ink/70 uppercase">Live Products</p>
              <p className="mt-1 text-2xl font-bold text-jd-navy">
                {stats.publishedProducts} / {stats.totalProducts}
              </p>
              <p className="mt-1 text-xs text-slate-500">Active catalogue</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-xs font-semibold text-jd-ink/70 uppercase">Media Assets</p>
              <p className="mt-1 text-2xl font-bold text-jd-navy">{stats.totalMediaAssets}</p>
              <p className="mt-1 text-xs text-slate-500">{stats.totalFaqs} FAQs configured</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-xs font-semibold text-jd-ink/70 uppercase">Version Snapshots</p>
              <p className="mt-1 text-2xl font-bold text-jd-blue">{stats.recentVersionsCount}</p>
              <p className="mt-1 text-xs text-slate-500">Rollback-ready</p>
            </CardContent>
          </Card>
        </div>
      ) : null}

      {pendingItems.length > 0 ? (
        <Card className="border-amber-300 bg-amber-50/70">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-amber-950">
                Unpublished Draft Changes Pending Review ({pendingItems.length})
              </span>
              <Badge tone="gold">Drafts Private</Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-2 text-xs text-amber-900">
            {pendingItems.map((item) => (
              <div
                key={`${item.type}-${item.id}`}
                className="flex flex-wrap items-center justify-between rounded bg-white/80 px-3 py-2"
              >
                <span className="font-semibold">{item.label}</span>
                <span className="text-slate-600">
                  {item.updatedAt ? `Saved ${new Date(item.updatedAt).toLocaleString()}` : 'Modified'}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}

      {/* All Submodule Shortcuts */}
      <div>
        <div className="mb-3 flex items-center gap-2">
          <Globe className="h-4 w-4 text-jd-blue" />
          <h2 className="text-base font-bold text-jd-navy">Website Management Submodules</h2>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {quickLinks.map((mod) => {
            const Icon = mod.icon;
            return (
              <Link key={mod.href} href={mod.href} className="block">
                <Card className="h-full transition-all hover:border-jd-blue hover:shadow-elevated">
                  <CardContent className="space-y-2 p-4">
                    <div className="flex items-center justify-between">
                      <Icon className="h-5 w-5 text-jd-blue" aria-hidden="true" />
                      <span className="text-[10px] font-semibold text-jd-gold uppercase">
                        Open &rarr;
                      </span>
                    </div>
                    <h3 className="text-sm font-bold text-jd-navy">{mod.label}</h3>
                    <p className="text-xs leading-relaxed text-jd-ink/75">{mod.desc}</p>
                  </CardContent>
                </Card>
              </Link>
            );
          })}
        </div>
      </div>

      <PublishConfirmModal
        open={publishOpen}
        onClose={() => setPublishOpen(false)}
        submitting={publishing}
        defaultSummary="Bulk publish pending Website Management drafts"
        onConfirm={handlePublishAll}
      />
    </div>
  );
}
