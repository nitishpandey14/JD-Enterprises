'use client';

import { useState } from 'react';
import { Image as ImageIcon, RotateCcw } from 'lucide-react';
import { PERMISSIONS } from '@jd/shared';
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
import { useAdminAuth } from '@/lib/auth-context';
import { useSiteSettingsCms } from '@/components/cms/useSiteSettingsCms';
import { SiteSettingsActionBar } from '@/components/cms/SiteSettingsActionBar';
import { MediaPickerModal } from '@/components/cms/MediaPickerModal';

export default function ThemeBrandingManagerPage() {
  const { hasPermission } = useAdminAuth();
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
    resetBranding,
    openDraftPreview,
  } = useSiteSettingsCms();

  const [pickerTarget, setPickerTarget] = useState<'officialLogoUrl' | 'faviconUrl' | null>(null);

  if (loading || !draft) {
    return <LoadingState label="Loading Theme & Branding Manager..." />;
  }

  const branding = draft.themeAndBranding;
  const canBrandWrite = hasPermission(PERMISSIONS.CMS_BRANDING_WRITE);

  function setColor(
    field:
      | 'primaryBlue'
      | 'deepNavy'
      | 'premiumGold'
      | 'lightGold'
      | 'background'
      | 'typography',
    val: string,
  ) {
    updateDraftSlice('themeAndBranding', { ...branding, [field]: val });
  }

  return (
    <div className="space-y-6">
      <SiteSettingsActionBar
        title="Theme & Branding Manager"
        subtitle="Manage official JD Enterprises White & Light-Blue palette (#FFFFFF, #EAF5FF, #D5EAFE, #78B9EA, #287DB8, #174C75), typography presets, official logo, and favicon."
        settings={settings}
        dirty={dirty}
        saving={saving}
        publishing={publishing}
        canEdit={canBrandWrite}
        defaultPublishSummary="Updated website Theme & Branding configuration"
        onSaveDraft={async () => {
          await saveDraftSlice({ themeAndBranding: branding });
        }}
        onPublish={async (summary) => {
          await publishSettings(summary, { themeAndBranding: branding });
        }}
        onPreview={() => openDraftPreview('home')}
      />

      {!canBrandWrite ? (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          Read-only view: Only authorized Website Administrators or Super Admins with{' '}
          <span className="font-mono">cms:branding_write</span> permission may modify brand colors
          or logo assets.
        </div>
      ) : (
        <div className="flex justify-end">
          <Button variant="outline" size="sm" onClick={() => void resetBranding()} disabled={saving}>
            <RotateCcw className="h-4 w-4" />
            <span>Reset to Official JD Enterprises Default</span>
          </Button>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader>
            <h2 className="text-base font-bold text-jd-navy">Brand Palette &amp; Presets</h2>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              {(
                [
                  { key: 'primaryBlue', label: 'Primary Blue (#287DB8)' },
                  { key: 'deepNavy', label: 'Deep Blue (#174C75)' },
                  { key: 'premiumGold', label: 'Sky Blue Accent (#78B9EA)' },
                  { key: 'lightGold', label: 'Soft Blue Surface (#D5EAFE)' },
                  { key: 'background', label: 'Canvas Background (#FFFFFF)' },
                  { key: 'typography', label: 'Main Typography (#20364A)' },
                ] as const
              ).map(({ key, label }) => (
                <FormField key={key} id={`clr-${key}`} label={label}>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      disabled={!canBrandWrite}
                      value={branding[key]}
                      onChange={(e) => setColor(key, e.target.value)}
                      className="h-10 w-12 cursor-pointer rounded border border-slate-300 bg-white p-1"
                    />
                    <Input
                      id={`clr-${key}`}
                      disabled={!canBrandWrite}
                      value={branding[key]}
                      onChange={(e) => setColor(key, e.target.value)}
                    />
                  </div>
                </FormField>
              ))}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField id="th-font" label="Typography Preset">
                <Select
                  id="th-font"
                  disabled={!canBrandWrite}
                  value={branding.typographyPreset}
                  onChange={(e) =>
                    updateDraftSlice('themeAndBranding', {
                      ...branding,
                      typographyPreset: e.target.value as 'corporate-sans' | 'editorial-clean',
                    })
                  }
                >
                  <option value="corporate-sans">Corporate Sans (Default)</option>
                  <option value="editorial-clean">Editorial Serif Clean</option>
                </Select>
              </FormField>

              <FormField id="th-btn" label="Button Corner Variant">
                <Select
                  id="th-btn"
                  disabled={!canBrandWrite}
                  value={branding.buttonVariant}
                  onChange={(e) =>
                    updateDraftSlice('themeAndBranding', {
                      ...branding,
                      buttonVariant: e.target.value as 'solid-rounded' | 'sharp-enterprise',
                    })
                  }
                >
                  <option value="solid-rounded">Solid Rounded Corporate</option>
                  <option value="sharp-enterprise">Sharp Enterprise Corners</option>
                </Select>
              </FormField>
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader>
            <h2 className="text-base font-bold text-jd-navy">Official Logo &amp; Palette Preview</h2>
          </CardHeader>
          <CardContent className="space-y-4">
            <FormField
              id="th-logo"
              label="Official Logo Asset Path / URL"
              hint="Logo renders cleanly without recoloring or distortion."
            >
              <div className="flex gap-2">
                <Input
                  id="th-logo"
                  disabled={!canBrandWrite}
                  value={branding.officialLogoUrl ?? ''}
                  onChange={(e) =>
                    updateDraftSlice('themeAndBranding', {
                      ...branding,
                      officialLogoUrl: e.target.value.trim() || null,
                    })
                  }
                />
                {canBrandWrite ? (
                  <Button
                    variant="outline"
                    onClick={() => setPickerTarget('officialLogoUrl')}
                  >
                    <ImageIcon className="h-4 w-4" />
                  </Button>
                ) : null}
              </div>
            </FormField>

            <FormField id="th-fav" label="Favicon Asset URL (ICO/PNG)">
              <div className="flex gap-2">
                <Input
                  id="th-fav"
                  disabled={!canBrandWrite}
                  value={branding.faviconUrl ?? ''}
                  onChange={(e) =>
                    updateDraftSlice('themeAndBranding', {
                      ...branding,
                      faviconUrl: e.target.value.trim() || null,
                    })
                  }
                />
                {canBrandWrite ? (
                  <Button variant="outline" onClick={() => setPickerTarget('faviconUrl')}>
                    <ImageIcon className="h-4 w-4" />
                  </Button>
                ) : null}
              </div>
            </FormField>

            <div className="space-y-2 rounded-lg border border-slate-200 p-4">
              <p className="text-xs font-bold text-jd-navy uppercase">Live Color Swatches</p>
              <div className="grid grid-cols-6 gap-2">
                {[
                  branding.primaryBlue,
                  branding.deepNavy,
                  branding.premiumGold,
                  branding.lightGold,
                  branding.background,
                  branding.typography,
                ].map((hex, i) => (
                  <div key={`${hex}-${i}`} className="text-center">
                    <div
                      className="h-10 w-full rounded border border-slate-300"
                      style={{ backgroundColor: hex }}
                    />
                    <span className="mt-1 block font-mono text-[9px] text-slate-600">{hex}</span>
                  </div>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <MediaPickerModal
        open={pickerTarget !== null}
        onClose={() => setPickerTarget(null)}
        folderHint="branding"
        onSelect={(asset) => {
          if (!pickerTarget) return;
          updateDraftSlice('themeAndBranding', {
            ...branding,
            [pickerTarget]: asset.publicUrl,
          });
        }}
      />
    </div>
  );
}
