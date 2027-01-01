'use client';

import { useState } from 'react';
import { Image as ImageIcon } from 'lucide-react';
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  FormField,
  Input,
  LoadingState,
  Select,
} from '@jd/ui';
import { useSiteSettingsCms } from '@/components/cms/useSiteSettingsCms';
import { SiteSettingsActionBar } from '@/components/cms/SiteSettingsActionBar';
import { MediaPickerModal } from '@/components/cms/MediaPickerModal';

export default function HeaderManagerPage() {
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

  const [mediaOpen, setMediaOpen] = useState(false);

  if (loading || !draft) {
    return <LoadingState label="Loading Header Manager..." />;
  }

  const header = draft.header;

  return (
    <div className="space-y-6">
      <SiteSettingsActionBar
        title="Header Manager"
        subtitle="Configure official logo path, top contact announcement bar, primary CTA button, and header appearance."
        settings={settings}
        dirty={dirty}
        saving={saving}
        publishing={publishing}
        defaultPublishSummary="Updated website Header configuration"
        onSaveDraft={async () => {
          await saveDraftSlice({ header });
        }}
        onPublish={async (summary) => {
          await publishSettings(summary, { header });
        }}
        onPreview={() => openDraftPreview('home')}
      />

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader>
            <h2 className="text-base font-bold text-jd-navy">Header Settings</h2>
          </CardHeader>
          <CardContent className="space-y-4">
            <FormField
              id="hdr-logo"
              label="Header Logo Path / URL"
              hint="Official JD Enterprises logo renders verbatim at natural aspect ratio."
            >
              <div className="flex gap-2">
                <Input
                  id="hdr-logo"
                  value={header.logoUrl ?? ''}
                  onChange={(e) =>
                    updateDraftSlice('header', {
                      ...header,
                      logoUrl: e.target.value.trim() || null,
                    })
                  }
                  placeholder="/assets/brand/logo.png"
                />
                <Button variant="outline" onClick={() => setMediaOpen(true)}>
                  <ImageIcon className="h-4 w-4" />
                  <span>Media</span>
                </Button>
              </div>
            </FormField>

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField id="hdr-cta-label" label="Primary CTA Button Label">
                <Input
                  id="hdr-cta-label"
                  value={header.ctaLabel}
                  onChange={(e) =>
                    updateDraftSlice('header', { ...header, ctaLabel: e.target.value })
                  }
                />
              </FormField>
              <FormField id="hdr-cta-href" label="Primary CTA Destination URL">
                <Input
                  id="hdr-cta-href"
                  value={header.ctaHref}
                  onChange={(e) =>
                    updateDraftSlice('header', { ...header, ctaHref: e.target.value })
                  }
                />
              </FormField>
            </div>

            <FormField id="hdr-theme" label="Header Surface Theme">
              <Select
                id="hdr-theme"
                value={header.theme}
                onChange={(e) =>
                  updateDraftSlice('header', {
                    ...header,
                    theme: e.target.value as 'light' | 'navy',
                  })
                }
              >
                <option value="light">Light Clean Corporate Header (White)</option>
                <option value="navy">Deep Navy Header (#123B5A)</option>
              </Select>
            </FormField>

            <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-jd-navy">
              <input
                type="checkbox"
                checked={header.showTopContactBar}
                onChange={(e) =>
                  updateDraftSlice('header', { ...header, showTopContactBar: e.target.checked })
                }
                className="rounded border-slate-300"
              />
              <span>Show top trade desk contact &amp; Buyer Portal announcement bar</span>
            </label>
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader>
            <h2 className="text-base font-bold text-jd-navy">Live Preview</h2>
          </CardHeader>
          <CardContent className="space-y-3">
            {header.showTopContactBar ? (
              <div className="rounded-t bg-jd-navy px-3 py-1.5 text-[10px] text-slate-200">
                {draft.contactAndSocial.location} &bull; {draft.contactAndSocial.phone}
              </div>
            ) : null}
            <div
              className={`flex items-center justify-between rounded border px-4 py-3 ${
                header.theme === 'navy'
                  ? 'border-jd-navy bg-jd-navy text-white'
                  : 'border-slate-200 bg-white text-jd-navy'
              }`}
            >
              <span className="text-sm font-bold">{draft.contactAndSocial.companyName}</span>
              <span className="rounded bg-jd-blue px-3 py-1 text-xs font-semibold text-white">
                {header.ctaLabel}
              </span>
            </div>
          </CardContent>
        </Card>
      </div>

      <MediaPickerModal
        open={mediaOpen}
        onClose={() => setMediaOpen(false)}
        folderHint="branding"
        onSelect={(asset) =>
          updateDraftSlice('header', { ...header, logoUrl: asset.publicUrl })
        }
      />
    </div>
  );
}
