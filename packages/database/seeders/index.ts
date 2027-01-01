import { seedRoles } from './roles.seeder.js';
import { seedInitialAdmin, type AdminSeedOptions } from './admin.seeder.js';
import { seedCategories } from './categories.seeder.js';
import { seedCmsConfig } from './cms.seeder.js';
import { seedCrmConfig } from './crm.seeder.js';
import { seedExportChecklistConfig } from './export-docs.seeder.js';

export interface SeedSummary {
  seededAt: string;
  rolesCount: number;
  adminEmail: string;
  adminCreated: boolean;
  categoriesCount: number;
  cmsPagesCount: number;
  productsCount: number;
}

/**
 * Runs controlled, idempotent reference data seeders ONLY.
 * Never inserts fake enquiries, buyers, quotations, orders, shipments, or unverified credentials.
 */
export async function runSeeders(adminOptions?: AdminSeedOptions): Promise<SeedSummary> {
  const rolesCount = await seedRoles();
  const adminResult = await seedInitialAdmin(adminOptions);
  const categoriesCount = await seedCategories();
  const cmsResult = await seedCmsConfig();
  await seedCrmConfig();
  await seedExportChecklistConfig();

  return {
    seededAt: new Date().toISOString(),
    rolesCount,
    adminEmail: adminResult.email,
    adminCreated: adminResult.created,
    categoriesCount,
    cmsPagesCount: cmsResult.pagesCount,
    productsCount: cmsResult.productsCount,
  };
}

export * from './roles.seeder.js';
export * from './admin.seeder.js';
export * from './categories.seeder.js';
export * from './cms.seeder.js';
export * from './crm.seeder.js';
export * from './export-docs.seeder.js';
