'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  GripVertical,
  Image as ImageIcon,
  Monitor,
  Plus,
  Rocket,
  Save,
  Smartphone,
  Tablet,
  Trash2,
} from 'lucide-react';
import { createApiClient, ApiClientError } from '@jd/api-client';
import {
  CMS_SECTION_TEMPLATES,
  PERMISSIONS,
  type CmsSectionBlockView,
  type CmsSectionTemplate,
} from '@jd/shared';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  FormField,
  Input,
  LoadingState,
  Select,
  Textarea,
  useToast,
} from '@jd/ui';
import { useAdminAuth } from '@/lib/auth-context';
import type { AdminCmsPageDto } from '@/lib/cms-types';
import { MediaPickerModal } from '@/components/cms/MediaPickerModal';
import { PublishConfirmModal } from '@/components/cms/PublishConfirmModal';

interface CmsPageBuilderProps {
  pageId?: string;
  pageSlug?: string;
  titleLabel?: string;
}

const TEMPLATE_LABELS: Record<CmsSectionTemplate, string> = {
  hero_slider: 'Hero Banner / Slider Block',
  company_intro: 'Company Introduction & Pillars',
  about_overview: 'About Overview & Governance',
  product_showcase: 'Product Showcase (Rice & Soybean)',
  featured_products: 'Featured Commodities Showcase',
  quality_standards: 'Quality Benchmarks Matrix',
  sourcing_process: 'Sourcing & Procurement Stages',
  export_process: 'Export Workflow Steps',
  global_markets: 'Global Markets & Trade Corridors',
  why_choose_us: 'Why Choose JD Enterprises',
  faq_list: 'Published FAQs Accordion',
  cta_banner: 'Buyer Enquiry CTA Banner',
  contact_block: 'Trade Desk Contact Block',
  rich_text_section: 'Rich Text & Bullet Section',
  spec_table: 'Technical Specification Table',
};

function defaultContentForTemplate(template: CmsSectionTemplate): Record<string, unknown> {
  switch (template) {
    case 'cta_banner':
      return {
        eyebrow: 'Export Enquiries',
        heading: 'Request a Commercial Commodity Quotation',
        description:
          'Share your destination port, required packing weight, and volume for an itemized FOB or CIF offer.',
        primaryCtaLabel: 'Request a Quote',
        primaryCtaHref: '/request-quote',
        secondaryCtaLabel: 'Contact Us',
        secondaryCtaHref: '/contact',
      };
    case 'rich_text_section':
      return {
        eyebrow: 'Trade Brief',
        heading: 'Structured Commodity Export Program',
        description: 'Clear commercial specifications paired with pre-shipment verification.',
        paragraphs: [
          'JD Enterprises coordinates direct sourcing, optical sorting, and export packing from Bhopal, Madhya Pradesh.',
        ],
        bullets: [
          'Containerized FCL dispatch via Mundra and Nhava Sheva ports',
          'Configurable MOQ and buyer-specific bag weights',
        ],
        ctaLabel: 'Discuss Requirements',
        ctaHref: '/request-quote',
      };
    case 'spec_table':
      return {
        eyebrow: 'Specifications',
        heading: 'Quality Parameters Matrix',
        description: 'Indicative parameters verified prior to dispatch.',
        rows: [
          { parameter: 'Moisture', value: '12.5% max', notes: 'Lot-tested before stuffing' },
          { parameter: 'Purity', value: '99% min', notes: 'Double Sortex cleaned' },
        ],
      };
    default:
      return {
        eyebrow: 'JD Enterprises',
        heading: TEMPLATE_LABELS[template],
        description: 'Managed content block updated via the Website Management console.',
        ctaLabel: 'Learn More',
        ctaHref: '/products',
      };
  }
}

export function CmsPageBuilder({ pageId, pageSlug, titleLabel }: CmsPageBuilderProps) {
  const { hasPermission } = useAdminAuth();
  const { pushToast } = useToast();

  const [page, setPage] = useState<AdminCmsPageDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [autosaveEnabled, setAutosaveEnabled] = useState(false);
  const [dirty, setDirty] = useState(false);

  // Editable draft state
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [pageHeading, setPageHeading] = useState('');
  const [subheading, setSubheading] = useState('');
  const [visibility, setVisibility] = useState<'public' | 'private'>('public');
  const [seoTitle, setSeoTitle] = useState('');
  const [seoDescription, setSeoDescription] = useState('');
  const [ogImageUrl, setOgImageUrl] = useState('');
  const [sections, setSections] = useState<CmsSectionBlockView[]>([]);

  const [selectedSectionId, setSelectedSectionId] = useState<string | null>(null);
  const [newTemplate, setNewTemplate] = useState<CmsSectionTemplate>('rich_text_section');
  const [activeTab, setActiveTab] = useState<'editor' | 'seo' | 'preview'>('editor');
  const [previewDevice, setPreviewDevice] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const [dragIndex, setDragIndex] = useState<number | null>(null);

  const [mediaTarget, setMediaTarget] = useState<'section_image' | 'og_image' | null>(null);
  const [publishOpen, setPublishOpen] = useState(false);

  const canEditContent = hasPermission(PERMISSIONS.CMS_EDIT_DRAFT);
  const canEditSeo = hasPermission(PERMISSIONS.CMS_SEO_WRITE) || canEditContent;
  const canPublish = hasPermission(PERMISSIONS.CMS_PUBLISH);
  const canPreview = hasPermission(PERMISSIONS.CMS_PREVIEW);

  const hydrateFromDto = useCallback((dto: AdminCmsPageDto) => {
    setPage(dto);
    const meta = dto.draftMeta ?? {
      title: dto.title,
      pageHeading: dto.pageHeading,
      subheading: dto.subheading,
      visibility: dto.visibility,
      seo: dto.seo,
    };
    setTitle(meta.title);
    setSlug(dto.slug);
    setPageHeading(meta.pageHeading);
    setSubheading(meta.subheading ?? '');
    setVisibility(meta.visibility);
    setSeoTitle(meta.seo?.title ?? '');
    setSeoDescription(meta.seo?.description ?? '');
    setOgImageUrl(meta.seo?.ogImageUrl ?? '');
    const sorted = [...(dto.draftSections ?? [])].sort((a, b) => a.order - b.order);
    setSections(sorted);
    setSelectedSectionId((prev) =>
      prev && sorted.some((s) => s.sectionId === prev) ? prev : (sorted[0]?.sectionId ?? null),
    );
    setDirty(false);
  }, []);

  const loadPage = useCallback(async () => {
    setLoading(true);
    try {
      const api = createApiClient();
      if (pageId) {
        const dto = await api.request<AdminCmsPageDto>(`/admin/cms/pages/${pageId}`);
        hydrateFromDto(dto);
      } else {
        const list = await api.request<AdminCmsPageDto[]>('/admin/cms/pages');
        const target = list.find((p) => p.slug === (pageSlug || 'home')) ?? list[0] ?? null;
        if (target) hydrateFromDto(target);
      }
    } catch (err) {
      pushToast({
        title: 'Failed to load page',
        message: err instanceof ApiClientError ? err.message : 'Unable to fetch CMS page',
        tone: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [pageId, pageSlug, hydrateFromDto, pushToast]);

  useEffect(() => {
    void loadPage();
  }, [loadPage]);

  // Warn before unloading page if draft edits have not been saved
  useEffect(() => {
    if (!dirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [dirty]);

  const handleSaveDraft = useCallback(
    async (silent = false) => {
      if (!page) return;
      setSaving(true);
      try {
        const api = createApiClient();
        const payload: Record<string, unknown> = {};
        if (canEditContent) {
          payload.title = title;
          payload.pageHeading = pageHeading;
          payload.subheading = subheading;
          payload.visibility = visibility;
          payload.sections = sections.map((s, idx) => ({ ...s, order: idx + 1 }));
        }
        if (canEditSeo) {
          if (!page.isSystemPage && slug !== page.slug) {
            payload.slug = slug;
          }
          payload.seo = {
            title: seoTitle || undefined,
            description: seoDescription || undefined,
            ogImageUrl: ogImageUrl || undefined,
          };
        }

        const updated = await api.request<AdminCmsPageDto>(`/admin/cms/pages/${page.id}/draft`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        hydrateFromDto(updated);
        if (!silent) {
          pushToast({
            title: 'Draft saved',
            message: 'Draft changes saved privately in MongoDB without changing the live site.',
            tone: 'success',
          });
        }
      } catch (err) {
        pushToast({
          title: 'Failed to save draft',
          message: err instanceof ApiClientError ? err.message : 'Unable to save draft',
          tone: 'error',
        });
      } finally {
        setSaving(false);
      }
    },
    [
      page,
      canEditContent,
      canEditSeo,
      title,
      pageHeading,
      subheading,
      visibility,
      sections,
      slug,
      seoTitle,
      seoDescription,
      ogImageUrl,
      hydrateFromDto,
      pushToast,
    ],
  );

  // Optional autosave timer
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!autosaveEnabled || !dirty || !page) return;
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      void handleSaveDraft(true);
    }, 3000);
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, [autosaveEnabled, dirty, page, handleSaveDraft]);

  async function handlePublish(changeSummary: string) {
    if (!page) return;
    setPublishing(true);
    try {
      if (dirty) {
        await handleSaveDraft(true);
      }
      const api = createApiClient();
      const res = await api.request<{ page: AdminCmsPageDto; version: { versionNumber: number } }>(
        `/admin/cms/pages/${page.id}/publish`,
        {
          method: 'POST',
          body: JSON.stringify({ changeSummary }),
        },
      );
      hydrateFromDto(res.page);
      setPublishOpen(false);
      pushToast({
        title: `Published v${res.version.versionNumber}`,
        message: 'Live website updated and version snapshot archived.',
        tone: 'success',
      });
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

  async function handleOpenLiveDraftPreview() {
    if (!page) return;
    try {
      if (dirty) {
        await handleSaveDraft(true);
      }
      const api = createApiClient();
      const res = await api.request<{ previewUrl: string }>('/admin/cms/preview-token', {
        method: 'POST',
        body: JSON.stringify({ pageSlug: page.slug }),
      });
      window.open(res.previewUrl, '_blank', 'noopener');
    } catch (err) {
      pushToast({
        title: 'Preview failed',
        message: err instanceof ApiClientError ? err.message : 'Unable to create preview link',
        tone: 'error',
      });
    }
  }

  const activeSection = useMemo(
    () => sections.find((s) => s.sectionId === selectedSectionId) ?? null,
    [sections, selectedSectionId],
  );

  function reorderSections(fromIndex: number, toIndex: number) {
    if (toIndex < 0 || toIndex >= sections.length || fromIndex === toIndex) return;
    const copy = [...sections];
    const [moved] = copy.splice(fromIndex, 1);
    copy.splice(toIndex, 0, moved!);
    setSections(copy.map((s, idx) => ({ ...s, order: idx + 1 })));
    setDirty(true);
  }

  function updateSection(sectionId: string, updater: (prev: CmsSectionBlockView) => CmsSectionBlockView) {
    setSections((prev) => prev.map((s) => (s.sectionId === sectionId ? updater(s) : s)));
    setDirty(true);
  }

  function addSection() {
    const newId = `${newTemplate}-${Date.now().toString(36).slice(-5)}`;
    const block: CmsSectionBlockView = {
      sectionId: newId,
      template: newTemplate,
      variant: 'default',
      enabled: true,
      order: sections.length + 1,
      backgroundStyle: 'white',
      content: defaultContentForTemplate(newTemplate),
    };
    setSections((prev) => [...prev, block]);
    setSelectedSectionId(newId);
    setActiveTab('editor');
    setDirty(true);
  }

  function removeSection(sectionId: string) {
    setSections((prev) =>
      prev.filter((s) => s.sectionId !== sectionId).map((s, idx) => ({ ...s, order: idx + 1 })),
    );
    if (selectedSectionId === sectionId) {
      setSelectedSectionId(null);
    }
    setDirty(true);
  }

  if (loading) {
    return <LoadingState label="Loading visual page builder..." />;
  }

  if (!page) {
    return (
      <Card>
        <CardContent className="p-6 text-sm text-jd-ink">Page record was not found.</CardContent>
      </Card>
    );
  }

  const previewWidthClass =
    previewDevice === 'mobile'
      ? 'max-w-[375px]'
      : previewDevice === 'tablet'
        ? 'max-w-[768px]'
        : 'max-w-full';

  return (
    <div className="space-y-6">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold text-jd-navy">
              {titleLabel || `Page Builder: ${page.title}`}
            </h1>
            <Badge tone={page.status === 'published' ? 'success' : 'warning'}>
              {page.status.toUpperCase()}
            </Badge>
            {page.hasUnpublishedChanges || dirty ? (
              <Badge tone="gold">
                {dirty ? 'Unsaved Edits' : 'Draft Pending Publish'}
              </Badge>
            ) : (
              <Badge tone="blue">In Sync with Live</Badge>
            )}
          </div>
          <p className="mt-1 text-xs text-jd-ink/70">
            Route: <span className="font-mono">/{page.slug === 'home' ? '' : page.slug}</span>
            {page.publishedAt
              ? ` • Last published ${new Date(page.publishedAt).toLocaleString()}`
              : ' • Not yet published'}
            {page.updatedBy ? ` • Edited by ${page.updatedBy.fullName}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-jd-ink">
            <input
              type="checkbox"
              checked={autosaveEnabled}
              onChange={(e) => setAutosaveEnabled(e.target.checked)}
              className="rounded border-slate-300"
            />
            <span>Autosave Drafts</span>
          </label>

          {canPreview ? (
            <Button variant="outline" size="sm" onClick={() => void handleOpenLiveDraftPreview()}>
              <Eye className="h-4 w-4" />
              <span>Preview Draft Tab</span>
            </Button>
          ) : null}

          {(canEditContent || canEditSeo) ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() => void handleSaveDraft(false)}
              disabled={saving}
            >
              <Save className="h-4 w-4" />
              <span>{saving ? 'Saving...' : 'Save Draft'}</span>
            </Button>
          ) : null}

          {canPublish ? (
            <Button size="sm" onClick={() => setPublishOpen(true)} disabled={publishing}>
              <Rocket className="h-4 w-4" />
              <span>Publish Live</span>
            </Button>
          ) : null}
        </div>
      </div>

      {/* Main Builder Split Grid */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Section Order Stack */}
        <Card className="lg:col-span-5">
          <CardHeader className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-jd-navy">Page Sections ({sections.length})</h2>
              <p className="text-xs text-jd-ink/70">
                Drag and drop rows or use arrows to reorder; toggle eye icon to show/hide.
              </p>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              {sections.map((section, idx) => {
                const isSelected = section.sectionId === selectedSectionId;
                const heading =
                  typeof section.content?.heading === 'string'
                    ? section.content.heading
                    : TEMPLATE_LABELS[section.template];

                return (
                  <div
                    key={section.sectionId}
                    draggable={canEditContent}
                    onDragStart={() => setDragIndex(idx)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => {
                      if (dragIndex !== null) {
                        reorderSections(dragIndex, idx);
                        setDragIndex(null);
                      }
                    }}
                    className={`flex items-center justify-between gap-2 rounded-lg border p-3 transition-all ${
                      isSelected
                        ? 'border-jd-blue bg-jd-blue/5 shadow-card'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    } ${!section.enabled ? 'opacity-60' : ''}`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedSectionId(section.sectionId);
                        setActiveTab('editor');
                      }}
                      className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                    >
                      <GripVertical
                        className="h-4 w-4 shrink-0 cursor-grab text-slate-400"
                        aria-hidden="true"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] font-bold text-jd-gold uppercase">
                            #{idx + 1} {section.template.replace(/_/g, ' ')}
                          </span>
                          {!section.enabled ? <Badge tone="neutral">Hidden</Badge> : null}
                        </div>
                        <p className="truncate text-sm font-semibold text-jd-navy">{heading}</p>
                      </div>
                    </button>

                    {canEditContent ? (
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          title="Move up"
                          disabled={idx === 0}
                          onClick={() => reorderSections(idx, idx - 1)}
                          className="rounded p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          title="Move down"
                          disabled={idx === sections.length - 1}
                          onClick={() => reorderSections(idx, idx + 1)}
                          className="rounded p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          title={section.enabled ? 'Hide section' : 'Show section'}
                          onClick={() =>
                            updateSection(section.sectionId, (s) => ({
                              ...s,
                              enabled: !s.enabled,
                            }))
                          }
                          className="rounded p-1 text-slate-600 hover:bg-slate-100"
                        >
                          {section.enabled ? (
                            <Eye className="h-3.5 w-3.5 text-emerald-700" />
                          ) : (
                            <EyeOff className="h-3.5 w-3.5 text-amber-700" />
                          )}
                        </button>
                        <button
                          type="button"
                          title="Remove section"
                          onClick={() => removeSection(section.sectionId)}
                          className="rounded p-1 text-red-600 hover:bg-red-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>

            {canEditContent ? (
              <div className="border-t border-slate-100 pt-4">
                <label className="mb-1.5 block text-xs font-bold text-jd-navy uppercase">
                  Add Predefined Section Template
                </label>
                <div className="flex gap-2">
                  <Select
                    value={newTemplate}
                    onChange={(e) => setNewTemplate(e.target.value as CmsSectionTemplate)}
                    className="flex-1"
                  >
                    {CMS_SECTION_TEMPLATES.map((tpl) => (
                      <option key={tpl} value={tpl}>
                        {TEMPLATE_LABELS[tpl]}
                      </option>
                    ))}
                  </Select>
                  <Button size="sm" onClick={addSection}>
                    <Plus className="h-4 w-4" />
                    <span>Add</span>
                  </Button>
                </div>
              </div>
            ) : null}
          </CardContent>
        </Card>

        {/* Right: Tabs for Section Inspector / Page SEO & Heading / Responsive Preview */}
        <Card className="lg:col-span-7">
          <CardHeader className="flex flex-wrap items-center justify-between gap-2 pb-3">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setActiveTab('editor')}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
                  activeTab === 'editor'
                    ? 'bg-jd-navy text-white'
                    : 'bg-jd-bg text-jd-ink hover:bg-slate-200'
                }`}
              >
                Section Inspector
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('seo')}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
                  activeTab === 'seo'
                    ? 'bg-jd-navy text-white'
                    : 'bg-jd-bg text-jd-ink hover:bg-slate-200'
                }`}
              >
                Heading, Route &amp; SEO
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('preview')}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
                  activeTab === 'preview'
                    ? 'bg-jd-navy text-white'
                    : 'bg-jd-bg text-jd-ink hover:bg-slate-200'
                }`}
              >
                Responsive Wireframe
              </button>
            </div>
          </CardHeader>

          <CardContent className="space-y-5">
            {activeTab === 'editor' ? (
              activeSection ? (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-jd-bg px-3.5 py-2.5 text-xs">
                    <span>
                      Editing: <strong className="text-jd-navy">{TEMPLATE_LABELS[activeSection.template]}</strong>
                    </span>
                    <Badge tone="blue">{activeSection.sectionId}</Badge>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <FormField id="sec-bg" label="Background Style">
                      <Select
                        id="sec-bg"
                        disabled={!canEditContent}
                        value={activeSection.backgroundStyle}
                        onChange={(e) =>
                          updateSection(activeSection.sectionId, (s) => ({
                            ...s,
                            backgroundStyle: e.target.value as CmsSectionBlockView['backgroundStyle'],
                          }))
                        }
                      >
                        <option value="white">White (#FFFFFF)</option>
                        <option value="surface">Light Surface (#F5F7FA)</option>
                        <option value="navy">Deep Navy (#123B5A)</option>
                        <option value="blue">Primary Blue (#155F91)</option>
                        <option value="gold-tint">Warm Gold Tint</option>
                      </Select>
                    </FormField>

                    <FormField id="sec-variant" label="Layout Variant">
                      <Input
                        id="sec-variant"
                        disabled={!canEditContent}
                        value={activeSection.variant}
                        onChange={(e) =>
                          updateSection(activeSection.sectionId, (s) => ({
                            ...s,
                            variant: e.target.value,
                          }))
                        }
                      />
                    </FormField>
                  </div>

                  <FormField id="sec-eyebrow" label="Section Eyebrow">
                    <Input
                      id="sec-eyebrow"
                      disabled={!canEditContent}
                      value={String(activeSection.content?.eyebrow ?? '')}
                      onChange={(e) =>
                        updateSection(activeSection.sectionId, (s) => ({
                          ...s,
                          content: { ...s.content, eyebrow: e.target.value },
                        }))
                      }
                    />
                  </FormField>

                  <FormField id="sec-heading" label="Section Heading">
                    <Input
                      id="sec-heading"
                      disabled={!canEditContent}
                      value={String(activeSection.content?.heading ?? '')}
                      onChange={(e) =>
                        updateSection(activeSection.sectionId, (s) => ({
                          ...s,
                          content: { ...s.content, heading: e.target.value },
                        }))
                      }
                    />
                  </FormField>

                  <FormField id="sec-desc" label="Description">
                    <Textarea
                      id="sec-desc"
                      rows={3}
                      disabled={!canEditContent}
                      value={String(activeSection.content?.description ?? '')}
                      onChange={(e) =>
                        updateSection(activeSection.sectionId, (s) => ({
                          ...s,
                          content: { ...s.content, description: e.target.value },
                        }))
                      }
                    />
                  </FormField>

                  {activeSection.template === 'rich_text_section' ? (
                    <div className="space-y-4">
                      <FormField
                        id="sec-paragraphs"
                        label="Body Paragraphs (separate with blank line)"
                      >
                        <Textarea
                          id="sec-paragraphs"
                          rows={4}
                          disabled={!canEditContent}
                          value={
                            Array.isArray(activeSection.content?.paragraphs)
                              ? (activeSection.content.paragraphs as string[]).join('\n\n')
                              : ''
                          }
                          onChange={(e) =>
                            updateSection(activeSection.sectionId, (s) => ({
                              ...s,
                              content: {
                                ...s.content,
                                paragraphs: e.target.value
                                  .split(/\n{2,}/)
                                  .map((p) => p.trim())
                                  .filter(Boolean),
                              },
                            }))
                          }
                        />
                      </FormField>
                      <FormField id="sec-bullets" label="Bullet Points (one per line)">
                        <Textarea
                          id="sec-bullets"
                          rows={3}
                          disabled={!canEditContent}
                          value={
                            Array.isArray(activeSection.content?.bullets)
                              ? (activeSection.content.bullets as string[]).join('\n')
                              : ''
                          }
                          onChange={(e) =>
                            updateSection(activeSection.sectionId, (s) => ({
                              ...s,
                              content: {
                                ...s.content,
                                bullets: e.target.value
                                  .split('\n')
                                  .map((b) => b.trim())
                                  .filter(Boolean),
                              },
                            }))
                          }
                        />
                      </FormField>
                    </div>
                  ) : null}

                  <div className="grid gap-4 sm:grid-cols-2">
                    <FormField id="sec-cta-label" label="Primary CTA Text">
                      <Input
                        id="sec-cta-label"
                        disabled={!canEditContent}
                        value={String(
                          activeSection.content?.primaryCtaLabel ??
                            activeSection.content?.ctaLabel ??
                            '',
                        )}
                        onChange={(e) =>
                          updateSection(activeSection.sectionId, (s) => ({
                            ...s,
                            content: {
                              ...s.content,
                              ...(activeSection.template === 'cta_banner'
                                ? { primaryCtaLabel: e.target.value }
                                : { ctaLabel: e.target.value }),
                            },
                          }))
                        }
                      />
                    </FormField>
                    <FormField id="sec-cta-href" label="Primary CTA Link">
                      <Input
                        id="sec-cta-href"
                        disabled={!canEditContent}
                        value={String(
                          activeSection.content?.primaryCtaHref ??
                            activeSection.content?.ctaHref ??
                            '',
                        )}
                        onChange={(e) =>
                          updateSection(activeSection.sectionId, (s) => ({
                            ...s,
                            content: {
                              ...s.content,
                              ...(activeSection.template === 'cta_banner'
                                ? { primaryCtaHref: e.target.value }
                                : { ctaHref: e.target.value }),
                            },
                          }))
                        }
                      />
                    </FormField>
                  </div>

                  <FormField id="sec-img" label="Section Visual Image URL">
                    <div className="flex gap-2">
                      <Input
                        id="sec-img"
                        disabled={!canEditContent}
                        value={String(activeSection.content?.imageUrl ?? '')}
                        onChange={(e) =>
                          updateSection(activeSection.sectionId, (s) => ({
                            ...s,
                            content: { ...s.content, imageUrl: e.target.value },
                          }))
                        }
                        placeholder="/assets/images/... or select from Media Library"
                      />
                      {canEditContent ? (
                        <Button
                          variant="outline"
                          onClick={() => setMediaTarget('section_image')}
                        >
                          <ImageIcon className="h-4 w-4" />
                          <span>Media</span>
                        </Button>
                      ) : null}
                    </div>
                  </FormField>
                </div>
              ) : (
                <div className="rounded-lg border border-dashed border-slate-300 p-8 text-center text-sm text-jd-ink/75">
                  Select a section on the left or click Add to configure a new content block.
                </div>
              )
            ) : activeTab === 'seo' ? (
              <div className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField id="pg-title" label="Page Menu / Navigation Title">
                    <Input
                      id="pg-title"
                      disabled={!canEditContent}
                      value={title}
                      onChange={(e) => {
                        setTitle(e.target.value);
                        setDirty(true);
                      }}
                    />
                  </FormField>
                  <FormField
                    id="pg-slug"
                    label="URL Slug"
                    hint={page.isSystemPage ? 'Core system route slug is protected' : 'Lowercase path segments'}
                  >
                    <Input
                      id="pg-slug"
                      disabled={page.isSystemPage || !canEditSeo}
                      value={slug}
                      onChange={(e) => {
                        setSlug(e.target.value);
                        setDirty(true);
                      }}
                    />
                  </FormField>
                </div>

                <FormField id="pg-heading" label="Primary Page H1 Heading">
                  <Input
                    id="pg-heading"
                    disabled={!canEditContent}
                    value={pageHeading}
                    onChange={(e) => {
                      setPageHeading(e.target.value);
                      setDirty(true);
                    }}
                  />
                </FormField>

                <FormField id="pg-subheading" label="Page Banner Subheading">
                  <Textarea
                    id="pg-subheading"
                    rows={2}
                    disabled={!canEditContent}
                    value={subheading}
                    onChange={(e) => {
                      setSubheading(e.target.value);
                      setDirty(true);
                    }}
                  />
                </FormField>

                <FormField id="pg-visibility" label="Visibility Status">
                  <Select
                    id="pg-visibility"
                    disabled={!canEditContent}
                    value={visibility}
                    onChange={(e) => {
                      setVisibility(e.target.value as 'public' | 'private');
                      setDirty(true);
                    }}
                  >
                    <option value="public">Public (Visible when Published)</option>
                    <option value="private">Private (Hidden from Public Routes)</option>
                  </Select>
                </FormField>

                <div className="border-t border-slate-100 pt-4 space-y-4">
                  <p className="text-xs font-bold tracking-wider text-jd-gold uppercase">
                    Search Engine Optimization (SEO)
                  </p>
                  <FormField id="seo-title" label="SEO Meta Title">
                    <Input
                      id="seo-title"
                      disabled={!canEditSeo}
                      value={seoTitle}
                      onChange={(e) => {
                        setSeoTitle(e.target.value);
                        setDirty(true);
                      }}
                      placeholder="Up to 120 characters"
                    />
                  </FormField>
                  <FormField id="seo-desc" label="SEO Meta Description">
                    <Textarea
                      id="seo-desc"
                      rows={3}
                      disabled={!canEditSeo}
                      value={seoDescription}
                      onChange={(e) => {
                        setSeoDescription(e.target.value);
                        setDirty(true);
                      }}
                      placeholder="Up to 320 characters"
                    />
                  </FormField>
                  <FormField id="seo-og" label="Open Graph Share Image">
                    <div className="flex gap-2">
                      <Input
                        id="seo-og"
                        disabled={!canEditSeo}
                        value={ogImageUrl}
                        onChange={(e) => {
                          setOgImageUrl(e.target.value);
                          setDirty(true);
                        }}
                      />
                      {canEditSeo ? (
                        <Button variant="outline" onClick={() => setMediaTarget('og_image')}>
                          <ImageIcon className="h-4 w-4" />
                          <span>Media</span>
                        </Button>
                      ) : null}
                    </div>
                  </FormField>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant={previewDevice === 'desktop' ? 'primary' : 'outline'}
                      onClick={() => setPreviewDevice('desktop')}
                    >
                      <Monitor className="h-3.5 w-3.5" />
                      <span>Desktop</span>
                    </Button>
                    <Button
                      size="sm"
                      variant={previewDevice === 'tablet' ? 'primary' : 'outline'}
                      onClick={() => setPreviewDevice('tablet')}
                    >
                      <Tablet className="h-3.5 w-3.5" />
                      <span>Tablet</span>
                    </Button>
                    <Button
                      size="sm"
                      variant={previewDevice === 'mobile' ? 'primary' : 'outline'}
                      onClick={() => setPreviewDevice('mobile')}
                    >
                      <Smartphone className="h-3.5 w-3.5" />
                      <span>Mobile</span>
                    </Button>
                  </div>
                </div>

                <div className="rounded-lg border border-slate-200 bg-jd-bg p-4">
                  <div
                    className={`mx-auto overflow-hidden rounded-lg border border-slate-300 bg-white transition-all ${previewWidthClass}`}
                  >
                    <div className="bg-jd-navy px-5 py-6 text-white">
                      <p className="text-[10px] font-bold text-jd-gold-light uppercase">
                        /{page.slug === 'home' ? '' : page.slug}
                      </p>
                      <h3 className="mt-1 text-lg font-bold">{pageHeading}</h3>
                      {subheading ? (
                        <p className="mt-1 text-xs text-slate-200">{subheading}</p>
                      ) : null}
                    </div>
                    <div className="divide-y divide-slate-200">
                      {sections
                        .filter((s) => s.enabled)
                        .map((s) => (
                          <div key={s.sectionId} className="px-5 py-4">
                            <div className="flex items-center justify-between gap-2 text-[10px] uppercase text-slate-500">
                              <span>
                                #{s.order} {s.template.replace(/_/g, ' ')}
                              </span>
                              <span>bg: {s.backgroundStyle}</span>
                            </div>
                            <p className="mt-1 text-sm font-bold text-jd-navy">
                              {String(s.content?.heading ?? TEMPLATE_LABELS[s.template])}
                            </p>
                            {typeof s.content?.description === 'string' ? (
                              <p className="mt-1 text-xs text-jd-ink/75">{s.content.description}</p>
                            ) : null}
                          </div>
                        ))}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <MediaPickerModal
        open={mediaTarget !== null}
        onClose={() => setMediaTarget(null)}
        folderHint="pages"
        onSelect={(asset) => {
          if (mediaTarget === 'og_image') {
            setOgImageUrl(asset.publicUrl);
            setDirty(true);
          } else if (mediaTarget === 'section_image' && activeSection) {
            updateSection(activeSection.sectionId, (s) => ({
              ...s,
              content: { ...s.content, imageUrl: asset.publicUrl },
            }));
          }
        }}
      />

      <PublishConfirmModal
        open={publishOpen}
        onClose={() => setPublishOpen(false)}
        submitting={publishing}
        defaultSummary={`Published updates for ${page.title}`}
        onConfirm={handlePublish}
      />
    </div>
  );
}
