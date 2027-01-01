'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Save, Settings2 } from 'lucide-react';
import { createApiClient, ApiClientError } from '@jd/api-client';
import { PERMISSIONS, type CrmConfigData } from '@jd/shared';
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
  useToast,
} from '@jd/ui';
import { useAdminAuth } from '@/lib/auth-context';

export default function CrmSettingsPage() {
  const { hasPermission } = useAdminAuth();
  const { pushToast } = useToast();
  const canEdit =
    hasPermission(PERMISSIONS.SETTINGS_WRITE) || hasPermission(PERMISSIONS.CRM_WRITE);

  const [config, setConfig] = useState<CrmConfigData | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadConfig = useCallback(async () => {
    setLoading(true);
    try {
      const api = createApiClient();
      const data = await api.request<CrmConfigData>('/admin/crm/config', { cache: 'no-store' });
      setConfig(data);
    } catch (err) {
      pushToast({
        title: 'Failed to load CRM settings',
        message: err instanceof ApiClientError ? err.message : 'Unable to fetch CRM configuration',
        tone: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [pushToast]);

  useEffect(() => {
    loadConfig();
  }, [loadConfig]);

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (!config) return;
    setSaving(true);
    try {
      const api = createApiClient();
      const updated = await api.request<CrmConfigData>('/admin/crm/config', {
        method: 'PATCH',
        body: JSON.stringify(config),
      });
      setConfig(updated);
      pushToast({
        title: 'CRM Configuration Saved',
        message: 'Status workflows and lead scoring criteria updated in MongoDB.',
        tone: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'Save Failed',
        message: err instanceof ApiClientError ? err.message : 'Unable to save CRM configuration',
        tone: 'error',
      });
    } finally {
      setSaving(false);
    }
  }

  if (loading || !config) {
    return <LoadingState label="Loading CRM configuration..." />;
  }

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <div className="flex items-center gap-2">
            <Settings2 className="h-6 w-6 text-jd-blue" />
            <h1 className="text-2xl font-bold text-jd-navy">
              CRM Pipeline &amp; Lead Scoring Configuration
            </h1>
          </div>
          <p className="mt-1 text-sm text-jd-ink/75">
            Customize enquiry status labels &amp; enabled states, and tune weighted lead
            qualification rules persisted in MongoDB.
          </p>
        </div>

        {canEdit ? (
          <Button type="submit" disabled={saving}>
            <Save className="h-4 w-4" />
            <span>{saving ? 'Saving...' : 'Save Configuration'}</span>
          </Button>
        ) : (
          <Badge tone="neutral">Read Only (requires crm:write or settings:write)</Badge>
        )}
      </div>

      {/* Enquiry Status Configuration */}
      <Card>
        <CardHeader>
          <span className="font-bold text-jd-navy">Configurable Enquiry Statuses</span>
        </CardHeader>
        <CardContent className="space-y-3">
          {config.enquiryStatuses.map((item, idx) => (
            <div
              key={item.key}
              className="grid items-center gap-3 rounded-md border border-slate-200 p-3 sm:grid-cols-12"
            >
              <div className="sm:col-span-3">
                <span className="font-mono text-xs font-bold text-jd-navy">{item.key}</span>
              </div>
              <div className="sm:col-span-4">
                <Input
                  disabled={!canEdit}
                  value={item.label}
                  onChange={(e) =>
                    setConfig((cfg) =>
                      cfg
                        ? {
                            ...cfg,
                            enquiryStatuses: cfg.enquiryStatuses.map((s, i) =>
                              i === idx ? { ...s, label: e.target.value } : s,
                            ),
                          }
                        : cfg,
                    )
                  }
                />
              </div>
              <div className="sm:col-span-3">
                <Select
                  disabled={!canEdit}
                  value={item.tone}
                  onChange={(e) =>
                    setConfig((cfg) =>
                      cfg
                        ? {
                            ...cfg,
                            enquiryStatuses: cfg.enquiryStatuses.map((s, i) =>
                              i === idx
                                ? {
                                    ...s,
                                    tone: e.target.value as typeof item.tone,
                                  }
                                : s,
                            ),
                          }
                        : cfg,
                    )
                  }
                >
                  <option value="blue">Blue</option>
                  <option value="gold">Gold</option>
                  <option value="success">Success (Green)</option>
                  <option value="warning">Warning (Amber)</option>
                  <option value="danger">Danger (Red)</option>
                  <option value="neutral">Neutral (Slate)</option>
                </Select>
              </div>
              <div className="flex items-center justify-end gap-2 sm:col-span-2">
                <label className="flex items-center gap-1.5 text-xs font-medium text-jd-navy">
                  <input
                    type="checkbox"
                    disabled={!canEdit}
                    checked={item.enabled}
                    onChange={(e) =>
                      setConfig((cfg) =>
                        cfg
                          ? {
                              ...cfg,
                              enquiryStatuses: cfg.enquiryStatuses.map((s, i) =>
                                i === idx ? { ...s, enabled: e.target.checked } : s,
                              ),
                            }
                          : cfg,
                      )
                    }
                  />
                  <span>Enabled</span>
                </label>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Lead Scoring Rules */}
      <Card>
        <CardHeader>
          <span className="font-bold text-jd-navy">Lead Qualification Scoring Weights</span>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {(
            [
              ['hasCompanyAndWorkEmail', 'Corporate Email & Company Name'],
              ['hasPhoneNumber', 'Direct Phone / WhatsApp'],
              ['isRfqOrProductEnquiry', 'Direct RFQ / Product Enquiry'],
              ['hasQuantitySpecified', 'Estimated Order Volume Provided'],
              ['hasDestinationPortOrIncoterm', 'Port or Incoterm Specified'],
              ['hasPackagingDetails', 'Packaging Details Included'],
              ['hasDetailedMessage', 'Detailed Specification Notes'],
              ['highPriorityOrUrgentBonus', 'High / Urgent Priority Bonus'],
              ['qualifiedThreshold', 'Auto-Qualification Threshold (10–100)'],
            ] as const
          ).map(([fieldKey, label]) => (
            <FormField key={fieldKey} id={`score-${fieldKey}`} label={label}>
              <Input
                id={`score-${fieldKey}`}
                type="number"
                disabled={!canEdit}
                min={fieldKey === 'qualifiedThreshold' ? 10 : 0}
                max={fieldKey === 'qualifiedThreshold' ? 100 : 50}
                value={String(config.scoringCriteria[fieldKey])}
                onChange={(e) => {
                  const val = Number(e.target.value) || 0;
                  setConfig((cfg) =>
                    cfg
                      ? {
                          ...cfg,
                          scoringCriteria: {
                            ...cfg.scoringCriteria,
                            [fieldKey]: val,
                          },
                        }
                      : cfg,
                  );
                }}
              />
            </FormField>
          ))}

          <FormField id="auto-follow-up-hrs" label="Default Follow-Up SLA (Hours)">
            <Input
              id="auto-follow-up-hrs"
              type="number"
              disabled={!canEdit}
              min={1}
              max={720}
              value={String(config.autoAssignFollowUpHours)}
              onChange={(e) =>
                setConfig((cfg) =>
                  cfg
                    ? { ...cfg, autoAssignFollowUpHours: Number(e.target.value) || 24 }
                    : cfg,
                )
              }
            />
          </FormField>
        </CardContent>
      </Card>
    </form>
  );
}
