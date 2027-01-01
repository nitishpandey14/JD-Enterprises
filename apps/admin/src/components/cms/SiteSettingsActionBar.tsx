'use client';

import { useState } from 'react';
import { Eye, Rocket, Save } from 'lucide-react';
import { PERMISSIONS } from '@jd/shared';
import { Badge, Button } from '@jd/ui';
import { useAdminAuth } from '@/lib/auth-context';
import type { AdminSiteSettingsDto } from '@/lib/cms-types';
import { PublishConfirmModal } from '@/components/cms/PublishConfirmModal';

interface SiteSettingsActionBarProps {
  title: string;
  subtitle: string;
  settings: AdminSiteSettingsDto | null;
  dirty: boolean;
  saving: boolean;
  publishing: boolean;
  canEdit?: boolean;
  defaultPublishSummary: string;
  onSaveDraft: () => Promise<void>;
  onPublish: (summary: string) => Promise<void>;
  onPreview: () => Promise<void>;
}

export function SiteSettingsActionBar({
  title,
  subtitle,
  settings,
  dirty,
  saving,
  publishing,
  canEdit,
  defaultPublishSummary,
  onSaveDraft,
  onPublish,
  onPreview,
}: SiteSettingsActionBarProps) {
  const { hasPermission } = useAdminAuth();
  const [publishOpen, setPublishOpen] = useState(false);

  const allowEdit = canEdit ?? hasPermission(PERMISSIONS.CMS_EDIT_DRAFT);
  const allowPublish = hasPermission(PERMISSIONS.CMS_PUBLISH);
  const allowPreview = hasPermission(PERMISSIONS.CMS_PREVIEW);

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold text-jd-navy">{title}</h1>
            {settings?.hasUnpublishedChanges || dirty ? (
              <Badge tone="gold">{dirty ? 'Unsaved Edits' : 'Draft Pending Publish'}</Badge>
            ) : (
              <Badge tone="success">Published Live</Badge>
            )}
          </div>
          <p className="mt-1 text-sm text-jd-ink/75">{subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {allowPreview ? (
            <Button variant="outline" size="sm" onClick={() => void onPreview()}>
              <Eye className="h-4 w-4" />
              <span>Preview Draft</span>
            </Button>
          ) : null}

          {allowEdit ? (
            <Button
              variant="outline"
              size="sm"
              disabled={saving}
              onClick={() => void onSaveDraft()}
            >
              <Save className="h-4 w-4" />
              <span>{saving ? 'Saving...' : 'Save Draft'}</span>
            </Button>
          ) : null}

          {allowPublish ? (
            <Button size="sm" disabled={publishing} onClick={() => setPublishOpen(true)}>
              <Rocket className="h-4 w-4" />
              <span>Publish Live</span>
            </Button>
          ) : null}
        </div>
      </div>

      <PublishConfirmModal
        open={publishOpen}
        onClose={() => setPublishOpen(false)}
        submitting={publishing}
        defaultSummary={defaultPublishSummary}
        onConfirm={async (summary) => {
          await onPublish(summary);
          setPublishOpen(false);
        }}
      />
    </>
  );
}
