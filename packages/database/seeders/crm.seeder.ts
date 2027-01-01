import type { CrmConfigData } from '@jd/shared';
import {
  CmsSiteSettingsModel,
  type CmsSiteSettingsPayload,
} from '../schemas/cms-site-settings.schema.js';

export const DEFAULT_CRM_CONFIG: CrmConfigData = {
  enquiryStatuses: [
    { key: 'new', label: 'New', enabled: true, sortOrder: 1, tone: 'blue' },
    { key: 'under_review', label: 'Under Review', enabled: true, sortOrder: 2, tone: 'gold' },
    { key: 'qualified', label: 'Qualified', enabled: true, sortOrder: 3, tone: 'success' },
    { key: 'quotation_pending', label: 'Quotation Pending', enabled: true, sortOrder: 4, tone: 'warning' },
    { key: 'quotation_sent', label: 'Quotation Sent', enabled: true, sortOrder: 5, tone: 'blue' },
    { key: 'negotiation', label: 'Negotiation', enabled: true, sortOrder: 6, tone: 'gold' },
    { key: 'converted', label: 'Converted', enabled: true, sortOrder: 7, tone: 'success' },
    { key: 'lost', label: 'Lost', enabled: true, sortOrder: 8, tone: 'danger' },
    { key: 'archived', label: 'Archived', enabled: true, sortOrder: 9, tone: 'neutral' },
  ],
  scoringCriteria: {
    hasCompanyAndWorkEmail: 15,
    hasPhoneNumber: 10,
    isRfqOrProductEnquiry: 15,
    hasQuantitySpecified: 20,
    hasDestinationPortOrIncoterm: 15,
    hasPackagingDetails: 10,
    hasDetailedMessage: 10,
    highPriorityOrUrgentBonus: 5,
    qualifiedThreshold: 60,
  },
  autoAssignFollowUpHours: 24,
};

/**
 * Seeds CRM status & lead scoring configuration ONLY.
 * Never creates fabricated enquiries, leads, or buyers.
 */
export async function seedCrmConfig(): Promise<boolean> {
  await CmsSiteSettingsModel.findOneAndUpdate(
    { key: 'crm' },
    {
      $setOnInsert: {
        key: 'crm',
        draftData: DEFAULT_CRM_CONFIG as unknown as CmsSiteSettingsPayload,
        publishedData: DEFAULT_CRM_CONFIG as unknown as CmsSiteSettingsPayload,
        status: 'published',
        publishedAt: new Date(),
      },
    },
    { upsert: true, new: true },
  );
  return true;
}
