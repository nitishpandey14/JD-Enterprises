import { DEFAULT_EXPORT_CHECKLIST } from '@jd/shared';
import {
  CmsSiteSettingsModel,
  type CmsSiteSettingsPayload,
} from '../schemas/cms-site-settings.schema.js';

/**
 * Seeds configurable Export Documentation Checklist template ONLY.
 * Never fabricates shipments, invoices, or export transactions.
 */
export async function seedExportChecklistConfig(): Promise<boolean> {
  const payload = {
    items: DEFAULT_EXPORT_CHECKLIST.map((item) => ({ ...item })),
    updatedAt: new Date().toISOString(),
  };

  await CmsSiteSettingsModel.findOneAndUpdate(
    { key: 'export_doc_checklist' },
    {
      $setOnInsert: {
        key: 'export_doc_checklist',
        draftData: payload as unknown as CmsSiteSettingsPayload,
        publishedData: payload as unknown as CmsSiteSettingsPayload,
        status: 'published',
        publishedAt: new Date(),
      },
    },
    { upsert: true, new: true },
  );
  return true;
}
