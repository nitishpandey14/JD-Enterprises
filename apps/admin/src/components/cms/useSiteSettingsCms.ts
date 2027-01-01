'use client';

import { useCallback, useEffect, useState } from 'react';
import { createApiClient, ApiClientError } from '@jd/api-client';
import type { CmsSiteSettingsData } from '@jd/shared';
import { useToast } from '@jd/ui';
import type { AdminSiteSettingsDto } from '@/lib/cms-types';

export function useSiteSettingsCms() {
  const { pushToast } = useToast();
  const [settings, setSettings] = useState<AdminSiteSettingsDto | null>(null);
  const [draft, setDraft] = useState<CmsSiteSettingsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [dirty, setDirty] = useState(false);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    try {
      const api = createApiClient();
      const dto = await api.request<AdminSiteSettingsDto>('/admin/cms/site-settings');
      setSettings(dto);
      setDraft(structuredClone(dto.draftData));
      setDirty(false);
    } catch (err) {
      pushToast({
        title: 'Failed to load site settings',
        message: err instanceof ApiClientError ? err.message : 'Unable to fetch site settings',
        tone: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [pushToast]);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirty]);

  const updateDraftSlice = useCallback(
    <K extends keyof CmsSiteSettingsData>(key: K, value: CmsSiteSettingsData[K]) => {
      setDraft((prev) => (prev ? { ...prev, [key]: value } : prev));
      setDirty(true);
    },
    [],
  );

  const saveDraftSlice = useCallback(
    async (
      partialPayload: Partial<CmsSiteSettingsData>,
      successMessage = 'Draft saved without altering the live website.',
    ): Promise<AdminSiteSettingsDto | null> => {
      setSaving(true);
      try {
        const api = createApiClient();
        const updated = await api.request<AdminSiteSettingsDto>(
          '/admin/cms/site-settings/draft',
          {
            method: 'PATCH',
            body: JSON.stringify(partialPayload),
          },
        );
        setSettings(updated);
        setDraft(structuredClone(updated.draftData));
        setDirty(false);
        pushToast({ title: 'Draft saved', message: successMessage, tone: 'success' });
        return updated;
      } catch (err) {
        pushToast({
          title: 'Save draft failed',
          message: err instanceof ApiClientError ? err.message : 'Unable to save draft',
          tone: 'error',
        });
        return null;
      } finally {
        setSaving(false);
      }
    },
    [pushToast],
  );

  const publishSettings = useCallback(
    async (
      changeSummary: string,
      pendingPartialPayload?: Partial<CmsSiteSettingsData>,
    ) => {
      setPublishing(true);
      try {
        const api = createApiClient();
        if (pendingPartialPayload) {
          await api.request('/admin/cms/site-settings/draft', {
            method: 'PATCH',
            body: JSON.stringify(pendingPartialPayload),
          });
        }
        const res = await api.request<{
          siteSettings: AdminSiteSettingsDto;
          version: { versionNumber: number };
        }>('/admin/cms/site-settings/publish', {
          method: 'POST',
          body: JSON.stringify({ changeSummary }),
        });
        setSettings(res.siteSettings);
        setDraft(structuredClone(res.siteSettings.draftData));
        setDirty(false);
        pushToast({
          title: `Published Global Settings v${res.version.versionNumber}`,
          message: 'Public website updated and version snapshot recorded.',
          tone: 'success',
        });
        return true;
      } catch (err) {
        pushToast({
          title: 'Publish failed',
          message: err instanceof ApiClientError ? err.message : 'Unable to publish site settings',
          tone: 'error',
        });
        return false;
      } finally {
        setPublishing(false);
      }
    },
    [pushToast],
  );

  const resetBranding = useCallback(async () => {
    setSaving(true);
    try {
      const api = createApiClient();
      const updated = await api.request<AdminSiteSettingsDto>(
        '/admin/cms/site-settings/reset-branding',
        { method: 'POST', body: '{}' },
      );
      setSettings(updated);
      setDraft(structuredClone(updated.draftData));
      setDirty(false);
      pushToast({
        title: 'Reset to official default palette',
        message: 'JD Enterprises Blue/Navy/Gold palette restored in draft.',
        tone: 'info',
      });
    } catch (err) {
      pushToast({
        title: 'Reset failed',
        message: err instanceof ApiClientError ? err.message : 'Unable to reset branding',
        tone: 'error',
      });
    } finally {
      setSaving(false);
    }
  }, [pushToast]);

  const openDraftPreview = useCallback(
    async (pageSlug = 'home') => {
      try {
        const api = createApiClient();
        const res = await api.request<{ previewUrl: string }>('/admin/cms/preview-token', {
          method: 'POST',
          body: JSON.stringify({ pageSlug }),
        });
        window.open(res.previewUrl, '_blank', 'noopener');
      } catch (err) {
        pushToast({
          title: 'Preview failed',
          message: err instanceof ApiClientError ? err.message : 'Unable to generate preview URL',
          tone: 'error',
        });
      }
    },
    [pushToast],
  );

  return {
    settings,
    draft,
    loading,
    saving,
    publishing,
    dirty,
    setDirty,
    reload: loadSettings,
    updateDraftSlice,
    saveDraftSlice,
    publishSettings,
    resetBranding,
    openDraftPreview,
  };
}
