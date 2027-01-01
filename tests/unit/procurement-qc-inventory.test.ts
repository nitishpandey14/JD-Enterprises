import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  BRAND_COLORS,
  COMPANY_INFO,
  PROCUREMENT_REQUEST_STATUSES,
  PROCUREMENT_REQUEST_STATUS_LABELS,
  PURCHASE_ORDER_STATUSES,
  PURCHASE_ORDER_STATUS_LABELS,
  QC_RESULTS,
  QC_RESULT_LABELS,
} from '@jd/shared';
import {
  goodsReceiptCreateSchema,
  goodsReceiptInspectSchema,
  supplierCreateSchema,
  supplierPaymentRecordSchema,
} from '@jd/validators';

describe('Phase 9 Unit Tests & White/Light-Blue Design System Tokens', () => {
  it('defines the approved White & Light-Blue brand tokens and unaltered logo asset across apps', () => {
    expect(BRAND_COLORS.pureWhite).toBe('#FFFFFF');
    expect(BRAND_COLORS.iceBlue).toBe('#EAF5FF');
    expect(BRAND_COLORS.softBlue).toBe('#D5EAFE');
    expect(BRAND_COLORS.skyBlue).toBe('#78B9EA');
    expect(BRAND_COLORS.primaryBlue).toBe('#287DB8');
    expect(BRAND_COLORS.deepBlue).toBe('#174C75');
    expect(BRAND_COLORS.mainText).toBe('#20364A');
    expect(BRAND_COLORS.secondaryText).toBe('#657B90');
    expect(BRAND_COLORS.border).toBe('#DCE8F2');

    // Official unaltered company logo exists in all 3 web apps + 3D visual renders exist
    for (const appName of ['frontend', 'admin', 'portal']) {
      const logoPath = path.resolve(
        process.cwd(),
        `apps/${appName}/public`,
        COMPANY_INFO.defaultLogoPath.replace(/^\/+/, ''),
      );
      expect(fs.existsSync(logoPath)).toBe(true);
    }

    for (const asset of [
      'hero-3d-commodities.jpg',
      'rice-3d-showcase.jpg',
      'soybean-3d-showcase.jpg',
      'logistics-3d-global.jpg',
    ]) {
      const p = path.resolve(process.cwd(), 'apps/frontend/public/assets/images', asset);
      expect(fs.existsSync(p)).toBe(true);
    }
  });

  it('defines complete labels for PRs, POs, and QC verdicts', () => {
    for (const st of PROCUREMENT_REQUEST_STATUSES) {
      expect(PROCUREMENT_REQUEST_STATUS_LABELS[st]).toBeTruthy();
    }
    for (const st of PURCHASE_ORDER_STATUSES) {
      expect(PURCHASE_ORDER_STATUS_LABELS[st]).toBeTruthy();
    }
    for (const q of QC_RESULTS) {
      expect(QC_RESULT_LABELS[q]).toBeTruthy();
    }
  });

  it('rejects accepted + rejected exceeding received quantities and unverified paid mismatches', () => {
    const validSupplier = supplierCreateSchema.safeParse({
      companyName: 'Narmada Valley Rice Mills',
      location: 'Pipariya',
      state: 'Madhya Pradesh',
      country: 'India',
      productCategories: ['rice'],
    });
    expect(validSupplier.success).toBe(true);

    const invalidGrn = goodsReceiptCreateSchema.safeParse({
      items: [
        {
          poItemIndex: 0,
          receivedQuantity: 20,
          acceptedQuantity: 15,
          rejectedQuantity: 10, // > 20!
        },
      ],
    });
    expect(invalidGrn.success).toBe(false);

    const validQcFail = goodsReceiptInspectSchema.safeParse({
      overallResult: 'fail',
      moisturePercent: 18.5,
      packagingCondition: 'Damp sacks',
      notes: 'Moisture exceeds max limit',
    });
    expect(validQcFail.success).toBe(true);

    const invalidVerifiedPay = supplierPaymentRecordSchema.safeParse({
      type: 'advance',
      amount: 50000,
      paidAmount: 0,
      verified: true,
    });
    expect(invalidVerifiedPay.success).toBe(false);

    const validUnverifiedPay = supplierPaymentRecordSchema.safeParse({
      type: 'advance',
      amount: 50000,
      paidAmount: 25000,
      verified: false,
    });
    expect(validUnverifiedPay.success).toBe(true);
  });
});
