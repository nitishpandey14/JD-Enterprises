import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { PUBLIC_PRODUCTS, getPublicVerifiedCredentials } from '../../apps/frontend/src/data/catalog';

describe('Phase 2 Public Website Catalog & Compliance', () => {
  it('provides Rice and Soybean products with required B2B export metadata and existing images', () => {
    expect(PUBLIC_PRODUCTS.map((p) => p.slug)).toEqual(['rice', 'soybean']);

    for (const product of PUBLIC_PRODUCTS) {
      expect(product.grades.length).toBeGreaterThan(0);
      expect(product.specifications.length).toBeGreaterThan(0);
      expect(product.packagingOptions.length).toBeGreaterThan(0);
      expect(product.moq.quantity).toBeGreaterThan(0);

      const imageDiskPath = path.resolve(
        process.cwd(),
        'apps/frontend/public',
        product.image.replace(/^\/+/, ''),
      );
      expect(fs.existsSync(imageDiskPath)).toBe(true);
    }
  });

  it('never exposes unverified GST/IEC/APEDA/FSSAI credentials publicly', () => {
    expect(getPublicVerifiedCredentials()).toEqual([]);
  });
});
