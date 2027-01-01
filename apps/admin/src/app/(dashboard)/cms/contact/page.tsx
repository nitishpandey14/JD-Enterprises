'use client';

import { Plus, ShieldAlert, Trash2 } from 'lucide-react';
import { PERMISSIONS } from '@jd/shared';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  FormField,
  Input,
  LoadingState,
} from '@jd/ui';
import { useAdminAuth } from '@/lib/auth-context';
import { useSiteSettingsCms } from '@/components/cms/useSiteSettingsCms';
import { SiteSettingsActionBar } from '@/components/cms/SiteSettingsActionBar';

export default function ContactSocialSettingsPage() {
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
    openDraftPreview,
  } = useSiteSettingsCms();

  if (loading || !draft) {
    return <LoadingState label="Loading Contact & Social Settings..." />;
  }

  const contact = draft.contactAndSocial;
  const creds = draft.companyCredentials ?? [];
  const canVerifyCreds = hasPermission(PERMISSIONS.CREDENTIALS_VERIFY);

  function savePayload() {
    return canVerifyCreds
      ? { contactAndSocial: contact, companyCredentials: creds }
      : { contactAndSocial: contact };
  }

  return (
    <div className="space-y-6">
      <SiteSettingsActionBar
        title="Contact, Social & Compliance Settings"
        subtitle="Update JD Enterprises phone, email, Bhopal headquarters address, business hours, social links, and verified statutory credentials."
        settings={settings}
        dirty={dirty}
        saving={saving}
        publishing={publishing}
        defaultPublishSummary="Updated Contact & Social trade desk information"
        onSaveDraft={async () => {
          await saveDraftSlice(savePayload());
        }}
        onPublish={async (summary) => {
          await publishSettings(summary, savePayload());
        }}
        onPreview={() => openDraftPreview('contact')}
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <h2 className="text-base font-bold text-jd-navy">Trade Desk Contact Channels</h2>
          </CardHeader>
          <CardContent className="space-y-4">
            <FormField id="cnt-name" label="Company Legal Name">
              <Input
                id="cnt-name"
                value={contact.companyName}
                onChange={(e) =>
                  updateDraftSlice('contactAndSocial', {
                    ...contact,
                    companyName: e.target.value,
                  })
                }
              />
            </FormField>
            <FormField id="cnt-loc" label="Primary Location">
              <Input
                id="cnt-loc"
                value={contact.location}
                onChange={(e) =>
                  updateDraftSlice('contactAndSocial', { ...contact, location: e.target.value })
                }
              />
            </FormField>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField id="cnt-email" label="Trade Email">
                <Input
                  id="cnt-email"
                  type="email"
                  value={contact.email}
                  onChange={(e) =>
                    updateDraftSlice('contactAndSocial', { ...contact, email: e.target.value })
                  }
                />
              </FormField>
              <FormField id="cnt-phone" label="Phone / WhatsApp">
                <Input
                  id="cnt-phone"
                  value={contact.phone}
                  onChange={(e) =>
                    updateDraftSlice('contactAndSocial', { ...contact, phone: e.target.value })
                  }
                />
              </FormField>
            </div>
            <FormField id="cnt-hrs" label="Business Hours">
              <Input
                id="cnt-hrs"
                value={contact.businessHours}
                onChange={(e) =>
                  updateDraftSlice('contactAndSocial', {
                    ...contact,
                    businessHours: e.target.value,
                  })
                }
              />
            </FormField>
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader className="flex items-center justify-between">
              <h2 className="text-base font-bold text-jd-navy">Social Links</h2>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  updateDraftSlice('contactAndSocial', {
                    ...contact,
                    socialLinks: [
                      ...contact.socialLinks,
                      { platform: 'LinkedIn', url: 'https://linkedin.com', enabled: true },
                    ],
                  })
                }
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Social</span>
              </Button>
            </CardHeader>
            <CardContent className="space-y-3">
              {contact.socialLinks.length === 0 ? (
                <p className="text-xs text-slate-500">No social media channels added yet.</p>
              ) : (
                contact.socialLinks.map((item, idx) => (
                  <div key={idx} className="grid gap-2 sm:grid-cols-12 sm:items-center">
                    <Input
                      value={item.platform}
                      onChange={(e) =>
                        updateDraftSlice('contactAndSocial', {
                          ...contact,
                          socialLinks: contact.socialLinks.map((s, i) =>
                            i === idx ? { ...s, platform: e.target.value } : s,
                          ),
                        })
                      }
                      placeholder="LinkedIn"
                      className="sm:col-span-4"
                    />
                    <Input
                      value={item.url}
                      onChange={(e) =>
                        updateDraftSlice('contactAndSocial', {
                          ...contact,
                          socialLinks: contact.socialLinks.map((s, i) =>
                            i === idx ? { ...s, url: e.target.value } : s,
                          ),
                        })
                      }
                      placeholder="https://..."
                      className="sm:col-span-5"
                    />
                    <label className="inline-flex items-center gap-1 text-xs sm:col-span-2">
                      <input
                        type="checkbox"
                        checked={item.enabled}
                        onChange={(e) =>
                          updateDraftSlice('contactAndSocial', {
                            ...contact,
                            socialLinks: contact.socialLinks.map((s, i) =>
                              i === idx ? { ...s, enabled: e.target.checked } : s,
                            ),
                          })
                        }
                      />
                      <span>On</span>
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        updateDraftSlice('contactAndSocial', {
                          ...contact,
                          socialLinks: contact.socialLinks.filter((_, i) => i !== idx),
                        })
                      }
                      className="rounded border border-red-200 p-1.5 text-red-600 hover:bg-red-50 sm:col-span-1"
                    >
                      <Trash2 className="mx-auto h-3.5 w-3.5" />
                    </button>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-jd-navy">
                  Statutory Credentials Registry
                </h2>
                <Badge tone={canVerifyCreds ? 'gold' : 'neutral'}>
                  {canVerifyCreds ? 'Verifier Authorized' : 'Super Admin Only'}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-start gap-2 rounded bg-jd-bg p-3 text-xs text-jd-ink/85">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-jd-gold" />
                <span>
                  Unverified registrations (GST, IEC, APEDA, FSSAI) remain automatically stripped
                  from all public endpoints until checked as Verified.
                </span>
              </div>
              {creds.map((cred, idx) => (
                <div key={cred.key} className="grid gap-2 sm:grid-cols-12 sm:items-center">
                  <span className="text-xs font-semibold text-jd-navy sm:col-span-4">
                    {cred.label}
                  </span>
                  <Input
                    disabled={!canVerifyCreds}
                    value={cred.value}
                    onChange={(e) =>
                      updateDraftSlice(
                        'companyCredentials',
                        creds.map((c, i) => (i === idx ? { ...c, value: e.target.value } : c)),
                      )
                    }
                    placeholder="Unverified / Not entered"
                    className="sm:col-span-5"
                  />
                  <label className="inline-flex items-center gap-1.5 text-xs sm:col-span-3">
                    <input
                      type="checkbox"
                      disabled={!canVerifyCreds}
                      checked={cred.verified}
                      onChange={(e) =>
                        updateDraftSlice(
                          'companyCredentials',
                          creds.map((c, i) =>
                            i === idx
                              ? {
                                  ...c,
                                  verified: e.target.checked,
                                  verifiedAt: e.target.checked ? new Date().toISOString() : null,
                                }
                              : c,
                          ),
                        )
                      }
                    />
                    <span>Verified</span>
                  </label>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
