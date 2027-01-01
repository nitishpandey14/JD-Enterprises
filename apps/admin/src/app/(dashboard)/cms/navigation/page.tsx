'use client';

import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import type { CmsNavItem } from '@jd/shared';
import { Button, Card, CardContent, CardHeader, Input, LoadingState } from '@jd/ui';
import { useSiteSettingsCms } from '@/components/cms/useSiteSettingsCms';
import { SiteSettingsActionBar } from '@/components/cms/SiteSettingsActionBar';

export default function NavigationManagerPage() {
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
    return <LoadingState label="Loading Navigation Manager..." />;
  }

  const nav = [...draft.navigation].sort((a, b) => a.order - b.order);

  function setNav(next: CmsNavItem[]) {
    updateDraftSlice(
      'navigation',
      next.map((item, idx) => ({ ...item, order: idx + 1 })),
    );
  }

  function moveItem(idx: number, dir: -1 | 1) {
    const target = idx + dir;
    if (target < 0 || target >= nav.length) return;
    const copy = [...nav];
    const [item] = copy.splice(idx, 1);
    copy.splice(target, 0, item!);
    setNav(copy);
  }

  function addTopItem() {
    setNav([
      ...nav,
      {
        id: `nav-${Date.now().toString(36).slice(-4)}`,
        label: 'New Link',
        href: '/about',
        order: nav.length + 1,
        enabled: true,
        children: [],
      },
    ]);
  }

  function addChild(parentIdx: number) {
    const next = nav.map((item, idx) =>
      idx === parentIdx
        ? {
            ...item,
            children: [...(item.children ?? []), { label: 'Submenu Link', href: '/products' }],
          }
        : item,
    );
    setNav(next);
  }

  return (
    <div className="space-y-6">
      <SiteSettingsActionBar
        title="Navigation Manager"
        subtitle="Manage top-bar navigation order, link visibility, URLs, and dropdown submenu items."
        settings={settings}
        dirty={dirty}
        saving={saving}
        publishing={publishing}
        defaultPublishSummary="Updated website header navigation structure"
        onSaveDraft={async () => {
          await saveDraftSlice({ navigation: nav });
        }}
        onPublish={async (summary) => {
          await publishSettings(summary, { navigation: nav });
        }}
        onPreview={() => openDraftPreview('home')}
      />

      <Card>
        <CardHeader className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-jd-navy">
              Primary Menu Items ({nav.length})
            </h2>
          </div>
          <Button size="sm" onClick={addTopItem}>
            <Plus className="h-4 w-4" />
            <span>Add Navigation Item</span>
          </Button>
        </CardHeader>
        <CardContent className="space-y-4">
          {nav.map((item, idx) => (
            <div key={item.id} className="space-y-3 rounded-lg border border-slate-200 p-4">
              <div className="grid gap-3 sm:grid-cols-12 sm:items-center">
                <div className="flex items-center gap-1 sm:col-span-2">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveItem(idx, -1)}
                    className="rounded border border-slate-200 p-1.5 hover:bg-jd-bg disabled:opacity-30"
                    title="Move Left / Up"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === nav.length - 1}
                    onClick={() => moveItem(idx, 1)}
                    className="rounded border border-slate-200 p-1.5 hover:bg-jd-bg disabled:opacity-30"
                    title="Move Right / Down"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <label className="ml-2 inline-flex items-center gap-1 text-xs">
                    <input
                      type="checkbox"
                      checked={item.enabled}
                      onChange={(e) =>
                        setNav(
                          nav.map((n, i) =>
                            i === idx ? { ...n, enabled: e.target.checked } : n,
                          ),
                        )
                      }
                    />
                    <span>Show</span>
                  </label>
                </div>

                <Input
                  value={item.label}
                  onChange={(e) =>
                    setNav(
                      nav.map((n, i) => (i === idx ? { ...n, label: e.target.value } : n)),
                    )
                  }
                  placeholder="Menu Label"
                  className="sm:col-span-4"
                />
                <Input
                  value={item.href}
                  onChange={(e) =>
                    setNav(
                      nav.map((n, i) => (i === idx ? { ...n, href: e.target.value } : n)),
                    )
                  }
                  placeholder="/route"
                  className="sm:col-span-4"
                />
                <div className="flex justify-end gap-1 sm:col-span-2">
                  <Button size="sm" variant="outline" onClick={() => addChild(idx)}>
                    <Plus className="h-3 w-3" />
                    <span>Sub</span>
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() => setNav(nav.filter((_, i) => i !== idx))}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>

              {item.children && item.children.length > 0 ? (
                <div className="space-y-2 border-l-2 border-jd-blue/30 pl-4">
                  <p className="text-[10px] font-bold text-jd-gold uppercase">
                    Dropdown Submenu Items
                  </p>
                  {item.children.map((child, cIdx) => (
                    <div key={cIdx} className="grid gap-2 sm:grid-cols-12">
                      <Input
                        value={child.label}
                        onChange={(e) =>
                          setNav(
                            nav.map((n, i) =>
                              i === idx
                                ? {
                                    ...n,
                                    children: n.children?.map((ch, j) =>
                                      j === cIdx ? { ...ch, label: e.target.value } : ch,
                                    ),
                                  }
                                : n,
                            ),
                          )
                        }
                        placeholder="Submenu Label"
                        className="sm:col-span-5"
                      />
                      <Input
                        value={child.href}
                        onChange={(e) =>
                          setNav(
                            nav.map((n, i) =>
                              i === idx
                                ? {
                                    ...n,
                                    children: n.children?.map((ch, j) =>
                                      j === cIdx ? { ...ch, href: e.target.value } : ch,
                                    ),
                                  }
                                : n,
                            ),
                          )
                        }
                        placeholder="/products/..."
                        className="sm:col-span-6"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setNav(
                            nav.map((n, i) =>
                              i === idx
                                ? {
                                    ...n,
                                    children: n.children?.filter((_, j) => j !== cIdx),
                                  }
                                : n,
                            ),
                          )
                        }
                        className="rounded border border-red-200 px-2 text-red-600 hover:bg-red-50 sm:col-span-1"
                      >
                        <Trash2 className="mx-auto h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
