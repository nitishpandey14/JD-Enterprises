'use client';

import { Plus, Trash2 } from 'lucide-react';
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  FormField,
  Input,
  LoadingState,
  Select,
  Textarea,
} from '@jd/ui';
import { useSiteSettingsCms } from '@/components/cms/useSiteSettingsCms';
import { SiteSettingsActionBar } from '@/components/cms/SiteSettingsActionBar';

export default function FooterManagerPage() {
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

  if (loading || !draft) {
    return <LoadingState label="Loading Footer Manager..." />;
  }

  const footer = draft.footer;

  function updateLink(
    group: 'quickLinks' | 'productLinks',
    idx: number,
    field: 'label' | 'href',
    val: string,
  ) {
    const updated = footer[group].map((link, i) =>
      i === idx ? { ...link, [field]: val } : link,
    );
    updateDraftSlice('footer', { ...footer, [group]: updated });
  }

  function addLink(group: 'quickLinks' | 'productLinks') {
    updateDraftSlice('footer', {
      ...footer,
      [group]: [...footer[group], { label: 'New Link', href: '/about' }],
    });
  }

  function removeLink(group: 'quickLinks' | 'productLinks', idx: number) {
    updateDraftSlice('footer', {
      ...footer,
      [group]: footer[group].filter((_, i) => i !== idx),
    });
  }

  return (
    <div className="space-y-6">
      <SiteSettingsActionBar
        title="Footer Manager"
        subtitle="Manage footer company description, quick trade links, product links, copyright text, and footer appearance."
        settings={settings}
        dirty={dirty}
        saving={saving}
        publishing={publishing}
        defaultPublishSummary="Updated website Footer links and copy"
        onSaveDraft={async () => {
          await saveDraftSlice({ footer });
        }}
        onPublish={async (summary) => {
          await publishSettings(summary, { footer });
        }}
        onPreview={() => openDraftPreview('home')}
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <h2 className="text-base font-bold text-jd-navy">Footer Copy &amp; Appearance</h2>
          </CardHeader>
          <CardContent className="space-y-4">
            <FormField id="ftr-desc" label="Company Footer Description">
              <Textarea
                id="ftr-desc"
                rows={3}
                value={footer.companyDescription}
                onChange={(e) =>
                  updateDraftSlice('footer', { ...footer, companyDescription: e.target.value })
                }
              />
            </FormField>
            <FormField id="ftr-copy" label="Copyright Text">
              <Input
                id="ftr-copy"
                value={footer.copyrightText}
                onChange={(e) =>
                  updateDraftSlice('footer', { ...footer, copyrightText: e.target.value })
                }
              />
            </FormField>
            <FormField id="ftr-theme" label="Footer Color Theme">
              <Select
                id="ftr-theme"
                value={footer.theme}
                onChange={(e) =>
                  updateDraftSlice('footer', {
                    ...footer,
                    theme: e.target.value as 'navy' | 'dark-slate',
                  })
                }
              >
                <option value="navy">JD Deep Navy (#123B5A)</option>
                <option value="dark-slate">Dark Enterprise Slate</option>
              </Select>
            </FormField>
          </CardContent>
        </Card>

        <div className="space-y-6">
          {(['quickLinks', 'productLinks'] as const).map((group) => (
            <Card key={group}>
              <CardHeader className="flex items-center justify-between">
                <h2 className="text-base font-bold text-jd-navy">
                  {group === 'quickLinks' ? 'Trade Operations Links' : 'Commodities Links'}
                </h2>
                <Button size="sm" variant="outline" onClick={() => addLink(group)}>
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Link</span>
                </Button>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {footer[group].map((item, idx) => (
                  <div key={idx} className="grid gap-2 sm:grid-cols-12">
                    <Input
                      value={item.label}
                      onChange={(e) => updateLink(group, idx, 'label', e.target.value)}
                      placeholder="Label"
                      className="sm:col-span-5"
                    />
                    <Input
                      value={item.href}
                      onChange={(e) => updateLink(group, idx, 'href', e.target.value)}
                      placeholder="/path"
                      className="sm:col-span-6"
                    />
                    <button
                      type="button"
                      onClick={() => removeLink(group, idx)}
                      aria-label="Remove footer link"
                      className="rounded border border-red-200 px-2 text-red-600 hover:bg-red-50 sm:col-span-1"
                    >
                      <Trash2 className="mx-auto h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}
