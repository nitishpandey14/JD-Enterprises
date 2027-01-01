'use client';

import { useState } from 'react';
import { ArrowDown, ArrowUp, Image as ImageIcon, Plus, Trash2 } from 'lucide-react';
import type { CmsHeroSlide } from '@jd/shared';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  FormField,
  Input,
  LoadingState,
  Textarea,
} from '@jd/ui';
import { useSiteSettingsCms } from '@/components/cms/useSiteSettingsCms';
import { SiteSettingsActionBar } from '@/components/cms/SiteSettingsActionBar';
import { MediaPickerModal } from '@/components/cms/MediaPickerModal';

export default function HeroSliderManagerPage() {
  const {
    settings,
    draft,
    loading,
    saving,
    publishing,
    dirty,
    updateDraftSlice,
    saveDraftSlice,
    publishSettings,
    openDraftPreview,
  } = useSiteSettingsCms();

  const [pickerState, setPickerState] = useState<{
    slideIdx: number;
    field: 'desktopImageUrl' | 'mobileImageUrl';
  } | null>(null);

  if (loading || !draft) {
    return <LoadingState label="Loading Hero Slider Manager..." />;
  }

  const slides = [...draft.heroSlider].sort((a, b) => a.order - b.order);

  function setSlides(next: CmsHeroSlide[]) {
    updateDraftSlice(
      'heroSlider',
      next.map((s, i) => ({ ...s, order: i + 1 })),
    );
  }

  function updateSlide(idx: number, patch: Partial<CmsHeroSlide>) {
    setSlides(slides.map((s, i) => (i === idx ? { ...s, ...patch } : s)));
  }

  function moveSlide(idx: number, dir: -1 | 1) {
    const target = idx + dir;
    if (target < 0 || target >= slides.length) return;
    const copy = [...slides];
    const [item] = copy.splice(idx, 1);
    copy.splice(target, 0, item!);
    setSlides(copy);
  }

  function addSlide() {
    setSlides([
      ...slides,
      {
        id: `hero-${Date.now().toString(36).slice(-4)}`,
        eyebrow: 'Bhopal, Madhya Pradesh • Export House',
        heading: 'Export-Grade Indian Rice & Non-GMO Soybean',
        description:
          'Containerized FCL shipments dispatched cleanly with pre-shipment quality documentation.',
        desktopImageUrl: '/assets/images/hero-commodities.jpg',
        mobileImageUrl: '/assets/images/hero-commodities.jpg',
        primaryCtaLabel: 'Request a Quote (RFQ)',
        primaryCtaHref: '/request-quote',
        secondaryCtaLabel: 'Explore Commodities',
        secondaryCtaHref: '/products',
        enabled: true,
        order: slides.length + 1,
      },
    ]);
  }

  return (
    <div className="space-y-6">
      <SiteSettingsActionBar
        title="Hero Slider Manager"
        subtitle="Manage homepage hero slides, headings, desktop & mobile imagery, and CTA buttons."
        settings={settings}
        dirty={dirty}
        saving={saving}
        publishing={publishing}
        defaultPublishSummary="Updated Hero Slider visuals and copy"
        onSaveDraft={async () => {
          await saveDraftSlice({ heroSlider: slides });
        }}
        onPublish={async (summary) => {
          await publishSettings(summary, { heroSlider: slides });
        }}
        onPreview={() => openDraftPreview('home')}
      />

      <div className="flex justify-end">
        <Button size="sm" onClick={addSlide}>
          <Plus className="h-4 w-4" />
          <span>Add Hero Slide</span>
        </Button>
      </div>

      <div className="space-y-6">
        {slides.map((slide, idx) => (
          <Card key={slide.id}>
            <CardHeader className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Badge tone="navy">Slide #{idx + 1}</Badge>
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-jd-navy">
                  <input
                    type="checkbox"
                    checked={slide.enabled}
                    onChange={(e) => updateSlide(idx, { enabled: e.target.checked })}
                  />
                  <span>Enabled</span>
                </label>
              </div>
              <div className="flex items-center gap-1.5">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={idx === 0}
                  onClick={() => moveSlide(idx, -1)}
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={idx === slides.length - 1}
                  onClick={() => moveSlide(idx, 1)}
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                </Button>
                {slides.length > 1 ? (
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() => setSlides(slides.filter((_, i) => i !== idx))}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                ) : null}
              </div>
            </CardHeader>
            <CardContent className="grid gap-6 lg:grid-cols-12">
              <div className="space-y-4 lg:col-span-7">
                <FormField id={`eyebrow-${idx}`} label="Eyebrow Tag">
                  <Input
                    id={`eyebrow-${idx}`}
                    value={slide.eyebrow}
                    onChange={(e) => updateSlide(idx, { eyebrow: e.target.value })}
                  />
                </FormField>
                <FormField id={`heading-${idx}`} label="Hero Heading (H1)" required>
                  <Input
                    id={`heading-${idx}`}
                    value={slide.heading}
                    onChange={(e) => updateSlide(idx, { heading: e.target.value })}
                  />
                </FormField>
                <FormField id={`desc-${idx}`} label="Description">
                  <Textarea
                    id={`desc-${idx}`}
                    rows={3}
                    value={slide.description}
                    onChange={(e) => updateSlide(idx, { description: e.target.value })}
                  />
                </FormField>
                <div className="grid gap-3 sm:grid-cols-2">
                  <FormField id={`cta1-l-${idx}`} label="Primary CTA Text">
                    <Input
                      id={`cta1-l-${idx}`}
                      value={slide.primaryCtaLabel}
                      onChange={(e) => updateSlide(idx, { primaryCtaLabel: e.target.value })}
                    />
                  </FormField>
                  <FormField id={`cta1-h-${idx}`} label="Primary CTA Link">
                    <Input
                      id={`cta1-h-${idx}`}
                      value={slide.primaryCtaHref}
                      onChange={(e) => updateSlide(idx, { primaryCtaHref: e.target.value })}
                    />
                  </FormField>
                  <FormField id={`cta2-l-${idx}`} label="Secondary CTA Text">
                    <Input
                      id={`cta2-l-${idx}`}
                      value={slide.secondaryCtaLabel ?? ''}
                      onChange={(e) => updateSlide(idx, { secondaryCtaLabel: e.target.value })}
                    />
                  </FormField>
                  <FormField id={`cta2-h-${idx}`} label="Secondary CTA Link">
                    <Input
                      id={`cta2-h-${idx}`}
                      value={slide.secondaryCtaHref ?? ''}
                      onChange={(e) => updateSlide(idx, { secondaryCtaHref: e.target.value })}
                    />
                  </FormField>
                </div>
              </div>

              <div className="space-y-4 lg:col-span-5">
                <FormField id={`desk-img-${idx}`} label="Desktop Hero Image">
                  <div className="space-y-2">
                    <img
                      src={slide.desktopImageUrl}
                      alt={slide.heading}
                      className="aspect-[16/10] w-full rounded-lg border border-slate-200 object-cover"
                    />
                    <div className="flex gap-2">
                      <Input
                        id={`desk-img-${idx}`}
                        value={slide.desktopImageUrl}
                        onChange={(e) => updateSlide(idx, { desktopImageUrl: e.target.value })}
                      />
                      <Button
                        variant="outline"
                        onClick={() => setPickerState({ slideIdx: idx, field: 'desktopImageUrl' })}
                      >
                        <ImageIcon className="h-4 w-4" />
                        <span>Choose / Upload</span>
                      </Button>
                    </div>
                  </div>
                </FormField>

                <FormField id={`mob-img-${idx}`} label="Mobile Hero Image">
                  <div className="flex gap-2">
                    <Input
                      id={`mob-img-${idx}`}
                      value={slide.mobileImageUrl}
                      onChange={(e) => updateSlide(idx, { mobileImageUrl: e.target.value })}
                    />
                    <Button
                      variant="outline"
                      onClick={() => setPickerState({ slideIdx: idx, field: 'mobileImageUrl' })}
                    >
                      <ImageIcon className="h-4 w-4" />
                      <span>Choose</span>
                    </Button>
                  </div>
                </FormField>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <MediaPickerModal
        open={pickerState !== null}
        onClose={() => setPickerState(null)}
        folderHint="hero"
        onSelect={(asset) => {
          if (!pickerState) return;
          updateSlide(pickerState.slideIdx, { [pickerState.field]: asset.publicUrl });
        }}
      />
    </div>
  );
}
