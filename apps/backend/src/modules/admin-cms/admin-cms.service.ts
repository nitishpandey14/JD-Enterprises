import {
  CMS_PAGE_STATUSES,
  PERMISSIONS,
  type CmsOverviewStats,
  type CmsPageMeta,
  type CmsSiteSettingsData,
} from '@jd/shared';
import {
  CmsFaqModel,
  CmsPageModel,
  CmsSiteSettingsModel,
  CmsVersionModel,
  DEFAULT_SITE_SETTINGS_DATA,
  MediaAssetModel,
  ProductModel,
  type CmsPageDocument,
  type CmsSectionBlock,
  type CmsSiteSettingsDocument,
} from '@jd/database';
import type {
  CmsFaqUpsertInput,
  CmsPageCreateInput,
  CmsPageDraftUpdateInput,
  CmsSiteSettingsDraftUpdateInput,
} from '@jd/validators';
import type { AppEnv } from '../../config/env.js';
import { hasPermission } from '../../middleware/authorize.js';
import { AppError } from '../../middleware/errorHandler.js';
import { triggerFrontendRevalidation } from '../../services/revalidate.service.js';
import { signCmsPreviewToken } from '../../utils/preview-token.js';

function clonePlain<T>(value: T): T {
  if (value === undefined || value === null) {
    return value;
  }
  return JSON.parse(JSON.stringify(value)) as T;
}

export interface CmsActorContext {
  userId: string;
  email: string;
  permissions: string[];
}

function resolveDraftMeta(page: CmsPageDocument): CmsPageMeta {
  if (page.draftMeta && page.draftMeta.title) {
    return page.draftMeta;
  }
  return {
    title: page.title,
    pageHeading: page.pageHeading,
    subheading: page.subheading,
    visibility: page.visibility,
    seo: {
      title: page.seo?.title,
      description: page.seo?.description,
      ogImageAssetId: page.seo?.ogImageAssetId ? String(page.seo.ogImageAssetId) : null,
      ogImageUrl: page.seo?.ogImageUrl,
    },
  };
}

function resolvePublishedMeta(page: CmsPageDocument): CmsPageMeta | null {
  if (page.publishedMeta && page.publishedMeta.title) {
    return page.publishedMeta;
  }
  if (page.status !== 'published') {
    return null;
  }
  return {
    title: page.title,
    pageHeading: page.pageHeading,
    subheading: page.subheading,
    visibility: page.visibility,
    seo: {
      title: page.seo?.title,
      description: page.seo?.description,
      ogImageAssetId: page.seo?.ogImageAssetId ? String(page.seo.ogImageAssetId) : null,
      ogImageUrl: page.seo?.ogImageUrl,
    },
  };
}

export function mapAdminPageDto(page: CmsPageDocument) {
  const draftMeta = resolveDraftMeta(page);
  const publishedMeta = resolvePublishedMeta(page);
  const updatedByObj = page.updatedBy as unknown as {
    _id?: unknown;
    email?: string;
    fullName?: string;
  } | null;

  const hasUnpublishedChanges =
    page.status !== 'published' ||
    JSON.stringify(page.draftSections ?? []) !== JSON.stringify(page.publishedSections ?? []) ||
    JSON.stringify(draftMeta) !== JSON.stringify(publishedMeta);

  return {
    id: String(page._id),
    slug: page.slug,
    title: page.title,
    pageHeading: page.pageHeading,
    subheading: page.subheading,
    template: page.template,
    isSystemPage: page.isSystemPage,
    draftMeta,
    publishedMeta,
    draftSections: page.draftSections ?? [],
    publishedSections: page.publishedSections ?? [],
    status: page.status,
    visibility: page.visibility,
    scheduledPublishAt: page.scheduledPublishAt ? page.scheduledPublishAt.toISOString() : null,
    seo: {
      title: page.seo?.title,
      description: page.seo?.description,
      ogImageAssetId: page.seo?.ogImageAssetId ? String(page.seo.ogImageAssetId) : null,
      ogImageUrl: page.seo?.ogImageUrl,
    },
    hasUnpublishedChanges,
    lastSavedAt: page.lastSavedAt ? page.lastSavedAt.toISOString() : null,
    publishedAt: page.publishedAt ? page.publishedAt.toISOString() : null,
    updatedAt: (page.get('updatedAt') as Date | undefined)?.toISOString() ?? null,
    updatedBy:
      updatedByObj && updatedByObj.email
        ? {
            id: String(updatedByObj._id),
            email: updatedByObj.email,
            fullName: updatedByObj.fullName ?? updatedByObj.email,
          }
        : null,
  };
}

async function getOrCreateSiteSettings(): Promise<CmsSiteSettingsDocument> {
  const existing = await CmsSiteSettingsModel.findOne({ key: 'global' }).populate(
    'updatedBy',
    'email fullName',
  );
  if (existing) {
    return existing;
  }
  const created = await CmsSiteSettingsModel.create({
    key: 'global',
    draftData: clonePlain(DEFAULT_SITE_SETTINGS_DATA),
    publishedData: clonePlain(DEFAULT_SITE_SETTINGS_DATA),
    status: 'published',
    publishedAt: new Date(),
  });
  return created;
}

function mapSiteSettingsDto(doc: CmsSiteSettingsDocument) {
  const updatedByObj = doc.updatedBy as unknown as {
    _id?: unknown;
    email?: string;
    fullName?: string;
  } | null;

  const hasUnpublishedChanges =
    doc.status === 'draft' ||
    JSON.stringify(doc.draftData) !== JSON.stringify(doc.publishedData);

  return {
    id: String(doc._id),
    key: doc.key,
    draftData: doc.draftData,
    publishedData: doc.publishedData,
    status: doc.status,
    hasUnpublishedChanges,
    publishedAt: doc.publishedAt ? doc.publishedAt.toISOString() : null,
    updatedAt: (doc.get('updatedAt') as Date | undefined)?.toISOString() ?? null,
    updatedBy:
      updatedByObj && updatedByObj.email
        ? {
            id: String(updatedByObj._id),
            email: updatedByObj.email,
            fullName: updatedByObj.fullName ?? updatedByObj.email,
          }
        : null,
    defaultThemeAndBranding: DEFAULT_SITE_SETTINGS_DATA.themeAndBranding,
  };
}

async function nextVersionNumber(entityType: string, entityId: string): Promise<number> {
  const latest = await CmsVersionModel.findOne({ entityType, entityId })
    .sort({ versionNumber: -1 })
    .select('versionNumber');
  return (latest?.versionNumber ?? 0) + 1;
}

export class AdminCmsService {
  constructor(private readonly env: AppEnv) {}

  async getOverview(): Promise<{
    stats: CmsOverviewStats;
    pendingItems: Array<{ type: 'page' | 'site_settings'; id: string; label: string; updatedAt: string | null }>;
  }> {
    const [pages, settings, draftProductsCount, publishedProducts, totalFaqs, totalMediaAssets, recentVersionsCount] =
      await Promise.all([
        CmsPageModel.find({}).populate('updatedBy', 'email fullName'),
        getOrCreateSiteSettings(),
        ProductModel.countDocuments({ status: 'draft' }),
        ProductModel.countDocuments({ status: 'published', visibility: 'public' }),
        CmsFaqModel.countDocuments({}),
        MediaAssetModel.countDocuments({}),
        CmsVersionModel.countDocuments({}),
      ]);
    const privatePublishedProductsCount = await ProductModel.countDocuments({
      status: 'published',
      visibility: 'private',
    });
    const totalProducts = draftProductsCount + publishedProducts + privatePublishedProductsCount;

    const mappedPages = pages.map(mapAdminPageDto);
    const pendingItems: Array<{
      type: 'page' | 'site_settings';
      id: string;
      label: string;
      updatedAt: string | null;
    }> = [];

    for (const p of mappedPages) {
      if (p.hasUnpublishedChanges && p.status !== 'archived') {
        pendingItems.push({
          type: 'page',
          id: p.id,
          label: `${p.title} (/${p.slug === 'home' ? '' : p.slug})`,
          updatedAt: p.lastSavedAt ?? p.updatedAt,
        });
      }
    }

    const mappedSettings = mapSiteSettingsDto(settings);
    if (mappedSettings.hasUnpublishedChanges) {
      pendingItems.push({
        type: 'site_settings',
        id: 'global',
        label: 'Global Site Settings (Header, Footer, Nav, Hero, Theme, Contact)',
        updatedAt: mappedSettings.updatedAt,
      });
    }

    return {
      stats: {
        totalPages: pages.length,
        publishedPages: pages.filter((p) => p.status === 'published').length,
        draftPages: pages.filter((p) => p.status === 'draft').length,
        archivedPages: pages.filter((p) => p.status === 'archived').length,
        unpublishedChangesCount: pendingItems.length,
        totalProducts,
        publishedProducts,
        totalFaqs,
        totalMediaAssets,
        recentVersionsCount,
        settingsStatus: settings.status,
        settingsLastPublishedAt: settings.publishedAt ? settings.publishedAt.toISOString() : null,
      },
      pendingItems,
    };
  }

  async listPages(statusFilter?: string) {
    const filter: Record<string, unknown> = {};
    if (statusFilter && (CMS_PAGE_STATUSES as readonly string[]).includes(statusFilter)) {
      filter.status = statusFilter;
    }
    const pages = await CmsPageModel.find(filter)
      .populate('updatedBy', 'email fullName')
      .sort({ isSystemPage: -1, updatedAt: -1 });
    return pages.map(mapAdminPageDto);
  }

  async getPageById(pageId: string) {
    const page = await CmsPageModel.findById(pageId).populate('updatedBy', 'email fullName');
    if (!page) {
      throw new AppError(404, 'CMS_PAGE_NOT_FOUND', 'CMS page not found');
    }
    return mapAdminPageDto(page);
  }

  async createPage(input: CmsPageCreateInput, actor: CmsActorContext) {
    const existing = await CmsPageModel.findOne({ slug: input.slug });
    if (existing) {
      throw new AppError(409, 'DUPLICATE_SLUG', `A page with slug "${input.slug}" already exists`);
    }

    const draftMeta: CmsPageMeta = {
      title: input.title,
      pageHeading: input.pageHeading,
      subheading: input.subheading,
      visibility: input.visibility,
      seo: {
        title: input.seo?.title,
        description: input.seo?.description,
        ogImageAssetId: input.seo?.ogImageAssetId ?? null,
        ogImageUrl: input.seo?.ogImageUrl,
      },
    };

    const created = await CmsPageModel.create({
      slug: input.slug,
      title: input.title,
      pageHeading: input.pageHeading,
      subheading: input.subheading,
      template: input.template,
      isSystemPage: false,
      draftMeta,
      publishedMeta: null,
      draftSections: input.sections as CmsSectionBlock[],
      publishedSections: [],
      status: 'draft',
      visibility: input.visibility,
      seo: {
        title: input.seo?.title,
        description: input.seo?.description,
        ogImageAssetId: (input.seo?.ogImageAssetId ?? null) as unknown as undefined,
        ogImageUrl: input.seo?.ogImageUrl,
      },
      lastSavedAt: new Date(),
      publishedAt: null,
      updatedBy: actor.userId as unknown as undefined,
    });

    await created.populate('updatedBy', 'email fullName');
    return mapAdminPageDto(created);
  }

  async duplicatePage(pageId: string, actor: CmsActorContext) {
    const source = await CmsPageModel.findById(pageId);
    if (!source) {
      throw new AppError(404, 'CMS_PAGE_NOT_FOUND', 'Source CMS page not found');
    }

    const baseSlug = `${source.slug === 'home' ? 'home-landing' : source.slug}-copy`;
    let candidateSlug = baseSlug;
    let suffix = 2;
    while (await CmsPageModel.exists({ slug: candidateSlug })) {
      candidateSlug = `${baseSlug}-${suffix}`;
      suffix += 1;
    }

    const sourceDraftMeta = resolveDraftMeta(source);
    const copyTitle = `${sourceDraftMeta.title} (Copy)`.slice(0, 140);

    const created = await CmsPageModel.create({
      slug: candidateSlug,
      title: copyTitle,
      pageHeading: sourceDraftMeta.pageHeading,
      subheading: sourceDraftMeta.subheading,
      template: source.template === 'home' ? 'standard' : source.template,
      isSystemPage: false,
      draftMeta: {
        ...clonePlain(sourceDraftMeta),
        title: copyTitle,
      },
      publishedMeta: null,
      draftSections: clonePlain(source.draftSections ?? []),
      publishedSections: [],
      status: 'draft',
      visibility: sourceDraftMeta.visibility,
      seo: clonePlain(sourceDraftMeta.seo ?? {}),
      lastSavedAt: new Date(),
      publishedAt: null,
      updatedBy: actor.userId as unknown as undefined,
    });

    await created.populate('updatedBy', 'email fullName');
    return mapAdminPageDto(created);
  }

  async updatePageDraft(
    pageId: string,
    input: CmsPageDraftUpdateInput,
    actor: CmsActorContext,
  ) {
    const page = await CmsPageModel.findById(pageId);
    if (!page) {
      throw new AppError(404, 'CMS_PAGE_NOT_FOUND', 'CMS page not found');
    }

    const isEditingContent =
      input.title !== undefined ||
      input.pageHeading !== undefined ||
      input.subheading !== undefined ||
      input.visibility !== undefined ||
      input.scheduledPublishAt !== undefined ||
      input.sections !== undefined;
    const isEditingSeoOrSlug = input.seo !== undefined || input.slug !== undefined;

    if (isEditingContent && !hasPermission(actor.permissions, PERMISSIONS.CMS_EDIT_DRAFT)) {
      throw new AppError(403, 'FORBIDDEN', 'Role lacks cms:edit_draft permission');
    }
    if (
      isEditingSeoOrSlug &&
      !hasPermission(actor.permissions, PERMISSIONS.CMS_SEO_WRITE) &&
      !hasPermission(actor.permissions, PERMISSIONS.CMS_EDIT_DRAFT)
    ) {
      throw new AppError(403, 'FORBIDDEN', 'Role lacks cms:seo_write or cms:edit_draft permission');
    }

    if (input.slug && input.slug !== page.slug) {
      if (page.isSystemPage) {
        throw new AppError(400, 'SYSTEM_SLUG_LOCKED', 'Core system page slugs cannot be renamed');
      }
      const dup = await CmsPageModel.findOne({ slug: input.slug });
      if (dup) {
        throw new AppError(409, 'DUPLICATE_SLUG', `A page with slug "${input.slug}" already exists`);
      }
      page.slug = input.slug;
    }

    const currentMeta = resolveDraftMeta(page);
    const nextMeta: CmsPageMeta = {
      title: input.title ?? currentMeta.title,
      pageHeading: input.pageHeading ?? currentMeta.pageHeading,
      subheading: input.subheading !== undefined ? input.subheading : currentMeta.subheading,
      visibility: input.visibility ?? currentMeta.visibility,
      seo: {
        ...currentMeta.seo,
        ...(input.seo ?? {}),
      },
    };

    // Preserve published state & live metadata untouched while saving draft revisions.
    page.draftMeta = nextMeta;
    page.markModified('draftMeta');

    if (input.sections !== undefined) {
      const normalized = [...input.sections]
        .sort((a, b) => a.order - b.order)
        .map((section, idx) => ({ ...section, order: idx + 1 }));
      page.draftSections = normalized as CmsSectionBlock[];
      page.markModified('draftSections');
    }

    if (input.scheduledPublishAt !== undefined) {
      page.scheduledPublishAt = input.scheduledPublishAt ? new Date(input.scheduledPublishAt) : null;
    }

    // If page has never been published yet, keep top-level admin-list metadata synced without making it public.
    if (page.status !== 'published') {
      page.title = nextMeta.title;
      page.pageHeading = nextMeta.pageHeading;
      page.subheading = nextMeta.subheading;
      page.visibility = nextMeta.visibility;
      page.seo = {
        title: nextMeta.seo.title,
        description: nextMeta.seo.description,
        ogImageAssetId: (nextMeta.seo.ogImageAssetId ?? null) as unknown as undefined,
        ogImageUrl: nextMeta.seo.ogImageUrl,
      };
    }

    page.lastSavedAt = new Date();
    page.updatedBy = actor.userId as unknown as typeof page.updatedBy;
    await page.save();
    await page.populate('updatedBy', 'email fullName');
    return mapAdminPageDto(page);
  }

  async publishPage(pageId: string, changeSummary: string, actor: CmsActorContext) {
    const page = await CmsPageModel.findById(pageId);
    if (!page) {
      throw new AppError(404, 'CMS_PAGE_NOT_FOUND', 'CMS page not found');
    }

    const draftMeta = resolveDraftMeta(page);
    const snapshotSections = clonePlain(page.draftSections ?? [])
      .sort((a, b) => a.order - b.order)
      .map((section, idx) => ({ ...section, order: idx + 1 }));

    page.publishedMeta = clonePlain(draftMeta);
    page.publishedSections = snapshotSections;
    page.draftSections = clonePlain(snapshotSections);
    page.title = draftMeta.title;
    page.pageHeading = draftMeta.pageHeading;
    page.subheading = draftMeta.subheading;
    page.visibility = draftMeta.visibility;
    page.seo = {
      title: draftMeta.seo.title,
      description: draftMeta.seo.description,
      ogImageAssetId: (draftMeta.seo.ogImageAssetId ?? null) as unknown as undefined,
      ogImageUrl: draftMeta.seo.ogImageUrl,
    };
    page.status = 'published';
    page.scheduledPublishAt = null;
    page.publishedAt = new Date();
    page.updatedBy = actor.userId as unknown as typeof page.updatedBy;

    page.markModified('publishedMeta');
    page.markModified('publishedSections');
    page.markModified('draftSections');
    page.markModified('seo');
    await page.save();

    const versionNumber = await nextVersionNumber('page', String(page._id));
    const version = await CmsVersionModel.create({
      entityType: 'page',
      entityId: String(page._id),
      versionNumber,
      snapshot: {
        slug: page.slug,
        meta: clonePlain(draftMeta),
        sections: snapshotSections,
      },
      changeSummary,
      publishedBy: actor.userId as unknown as undefined,
      publishedAt: new Date(),
    });

    const routePath = page.slug === 'home' ? '/' : `/${page.slug}`;
    await triggerFrontendRevalidation(this.env, {
      tags: ['cms-pages', 'cms-bootstrap', `cms-page:${page.slug}`],
      paths: ['/', routePath],
    });

    await page.populate('updatedBy', 'email fullName');
    return {
      page: mapAdminPageDto(page),
      version: {
        id: String(version._id),
        versionNumber: version.versionNumber,
        changeSummary: version.changeSummary,
        publishedAt: version.publishedAt.toISOString(),
      },
    };
  }

  async archivePage(pageId: string, actor: CmsActorContext) {
    const page = await CmsPageModel.findById(pageId);
    if (!page) {
      throw new AppError(404, 'CMS_PAGE_NOT_FOUND', 'CMS page not found');
    }
    if (page.slug === 'home') {
      throw new AppError(400, 'HOMEPAGE_CANNOT_ARCHIVE', 'The root homepage cannot be archived');
    }

    page.status = 'archived';
    page.updatedBy = actor.userId as unknown as typeof page.updatedBy;
    await page.save();
    await page.populate('updatedBy', 'email fullName');

    await triggerFrontendRevalidation(this.env, {
      tags: ['cms-pages', 'cms-bootstrap', `cms-page:${page.slug}`],
      paths: [`/${page.slug}`],
    });

    return mapAdminPageDto(page);
  }

  async restorePage(pageId: string, actor: CmsActorContext) {
    const page = await CmsPageModel.findById(pageId);
    if (!page) {
      throw new AppError(404, 'CMS_PAGE_NOT_FOUND', 'CMS page not found');
    }

    page.status = 'draft';
    page.updatedBy = actor.userId as unknown as typeof page.updatedBy;
    await page.save();
    await page.populate('updatedBy', 'email fullName');
    return mapAdminPageDto(page);
  }

  async deleteCustomPage(pageId: string) {
    const page = await CmsPageModel.findById(pageId);
    if (!page) {
      throw new AppError(404, 'CMS_PAGE_NOT_FOUND', 'CMS page not found');
    }
    if (page.isSystemPage) {
      throw new AppError(
        400,
        'SYSTEM_PAGE_PROTECTED',
        'System core pages cannot be permanently deleted; archive non-home pages instead',
      );
    }
    const slug = page.slug;
    await page.deleteOne();
    await triggerFrontendRevalidation(this.env, {
      tags: ['cms-pages', 'cms-bootstrap'],
      paths: [`/${slug}`],
    });
    return { deleted: true, id: pageId, slug };
  }

  async getSiteSettings() {
    const doc = await getOrCreateSiteSettings();
    return mapSiteSettingsDto(doc);
  }

  async updateSiteSettingsDraft(
    input: CmsSiteSettingsDraftUpdateInput,
    actor: CmsActorContext,
  ) {
    const touchesContent =
      input.header !== undefined ||
      input.footer !== undefined ||
      input.navigation !== undefined ||
      input.heroSlider !== undefined ||
      input.contactAndSocial !== undefined;

    if (touchesContent && !hasPermission(actor.permissions, PERMISSIONS.CMS_EDIT_DRAFT)) {
      throw new AppError(403, 'FORBIDDEN', 'Role lacks cms:edit_draft permission');
    }
    if (
      input.themeAndBranding !== undefined &&
      !hasPermission(actor.permissions, PERMISSIONS.CMS_BRANDING_WRITE)
    ) {
      throw new AppError(403, 'FORBIDDEN', 'Role lacks cms:branding_write permission');
    }
    if (
      input.companyCredentials !== undefined &&
      !hasPermission(actor.permissions, PERMISSIONS.CREDENTIALS_VERIFY)
    ) {
      throw new AppError(
        403,
        'FORBIDDEN',
        'Only Super Admin / authorized credential verifiers can alter verification records',
      );
    }

    const doc = await getOrCreateSiteSettings();
    const nextDraft: CmsSiteSettingsData = {
      ...clonePlain(doc.draftData),
      ...(input.header ? { header: input.header } : {}),
      ...(input.footer ? { footer: input.footer } : {}),
      ...(input.navigation
        ? {
            navigation: [...input.navigation]
              .sort((a, b) => a.order - b.order)
              .map((item, idx) => ({ ...item, order: idx + 1 })),
          }
        : {}),
      ...(input.heroSlider
        ? {
            heroSlider: [...input.heroSlider]
              .sort((a, b) => a.order - b.order)
              .map((slide, idx) => ({ ...slide, order: idx + 1 })),
          }
        : {}),
      ...(input.themeAndBranding ? { themeAndBranding: input.themeAndBranding } : {}),
      ...(input.contactAndSocial ? { contactAndSocial: input.contactAndSocial } : {}),
      ...(input.companyCredentials ? { companyCredentials: input.companyCredentials } : {}),
    };

    doc.draftData = nextDraft;
    doc.status = 'draft';
    doc.updatedBy = actor.userId as unknown as typeof doc.updatedBy;
    doc.markModified('draftData');
    await doc.save();
    await doc.populate('updatedBy', 'email fullName');
    return mapSiteSettingsDto(doc);
  }

  async resetBrandingDraft(actor: CmsActorContext) {
    const doc = await getOrCreateSiteSettings();
    doc.draftData = {
      ...clonePlain(doc.draftData),
      themeAndBranding: clonePlain(DEFAULT_SITE_SETTINGS_DATA.themeAndBranding),
      header: {
        ...doc.draftData.header,
        theme: DEFAULT_SITE_SETTINGS_DATA.header.theme,
      },
      footer: {
        ...doc.draftData.footer,
        theme: DEFAULT_SITE_SETTINGS_DATA.footer.theme,
      },
    };
    doc.status = 'draft';
    doc.updatedBy = actor.userId as unknown as typeof doc.updatedBy;
    doc.markModified('draftData');
    await doc.save();
    await doc.populate('updatedBy', 'email fullName');
    return mapSiteSettingsDto(doc);
  }

  async publishSiteSettings(changeSummary: string, actor: CmsActorContext) {
    const doc = await getOrCreateSiteSettings();
    doc.publishedData = clonePlain(doc.draftData);
    doc.status = 'published';
    doc.publishedAt = new Date();
    doc.updatedBy = actor.userId as unknown as typeof doc.updatedBy;
    doc.markModified('publishedData');
    await doc.save();

    const versionNumber = await nextVersionNumber('site_settings', 'global');
    const version = await CmsVersionModel.create({
      entityType: 'site_settings',
      entityId: 'global',
      versionNumber,
      snapshot: clonePlain(doc.publishedData) as unknown as Record<string, unknown>,
      changeSummary,
      publishedBy: actor.userId as unknown as undefined,
      publishedAt: new Date(),
    });

    await triggerFrontendRevalidation(this.env, {
      tags: ['cms-bootstrap', 'cms-pages', 'cms-products', 'cms-faqs'],
      paths: ['/'],
    });

    await doc.populate('updatedBy', 'email fullName');
    return {
      siteSettings: mapSiteSettingsDto(doc),
      version: {
        id: String(version._id),
        versionNumber: version.versionNumber,
        changeSummary: version.changeSummary,
        publishedAt: version.publishedAt.toISOString(),
      },
    };
  }

  async publishAllPending(changeSummary: string, actor: CmsActorContext) {
    const results: Array<{ type: 'page' | 'site_settings'; label: string; versionNumber: number }> = [];

    const settings = await getOrCreateSiteSettings();
    const mappedSettings = mapSiteSettingsDto(settings);
    if (mappedSettings.hasUnpublishedChanges) {
      const res = await this.publishSiteSettings(changeSummary, actor);
      results.push({
        type: 'site_settings',
        label: 'Global Site Settings',
        versionNumber: res.version.versionNumber,
      });
    }

    const allPages = await CmsPageModel.find({});
    const pages = allPages.filter((p) => p.status !== 'archived');
    for (const page of pages) {
      const mapped = mapAdminPageDto(page);
      if (mapped.hasUnpublishedChanges) {
        const res = await this.publishPage(String(page._id), changeSummary, actor);
        results.push({
          type: 'page',
          label: page.title,
          versionNumber: res.version.versionNumber,
        });
      }
    }

    return { publishedCount: results.length, items: results };
  }

  async listVersions(entityType?: string, entityId?: string, page = 1, limit = 30) {
    const filter: Record<string, unknown> = {};
    if (entityType) filter.entityType = entityType;
    if (entityId) filter.entityId = entityId;

    const total = await CmsVersionModel.countDocuments(filter);
    const docs = await CmsVersionModel.find(filter)
      .populate('publishedBy', 'email fullName')
      .sort({ publishedAt: -1, versionNumber: -1 })
      .skip((page - 1) * limit)
      .limit(limit);

    const data = docs.map((v) => {
      const pubObj = v.publishedBy as unknown as {
        _id?: unknown;
        email?: string;
        fullName?: string;
      } | null;
      return {
        id: String(v._id),
        entityType: v.entityType,
        entityId: v.entityId,
        versionNumber: v.versionNumber,
        changeSummary: v.changeSummary,
        snapshot: v.snapshot,
        publishedAt: v.publishedAt.toISOString(),
        publishedBy:
          pubObj && pubObj.email
            ? {
                id: String(pubObj._id),
                email: pubObj.email,
                fullName: pubObj.fullName ?? pubObj.email,
              }
            : null,
      };
    });

    return {
      data,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async rollbackVersion(versionId: string, actor: CmsActorContext) {
    const version = await CmsVersionModel.findById(versionId);
    if (!version) {
      throw new AppError(404, 'CMS_VERSION_NOT_FOUND', 'CMS version snapshot not found');
    }

    if (version.entityType === 'page') {
      const page = await CmsPageModel.findById(version.entityId);
      if (!page) {
        throw new AppError(404, 'CMS_PAGE_NOT_FOUND', 'Target CMS page for rollback no longer exists');
      }
      const snap = version.snapshot as {
        meta?: CmsPageMeta;
        sections?: CmsSectionBlock[];
      };
      const restoredMeta: CmsPageMeta = snap.meta ?? resolveDraftMeta(page);
      const restoredSections: CmsSectionBlock[] = clonePlain(snap.sections ?? []);

      page.draftMeta = clonePlain(restoredMeta);
      page.publishedMeta = clonePlain(restoredMeta);
      page.draftSections = clonePlain(restoredSections);
      page.publishedSections = clonePlain(restoredSections);
      page.title = restoredMeta.title;
      page.pageHeading = restoredMeta.pageHeading;
      page.subheading = restoredMeta.subheading;
      page.visibility = restoredMeta.visibility;
      page.seo = {
        title: restoredMeta.seo?.title,
        description: restoredMeta.seo?.description,
        ogImageAssetId: (restoredMeta.seo?.ogImageAssetId ?? null) as unknown as undefined,
        ogImageUrl: restoredMeta.seo?.ogImageUrl,
      };
      page.status = 'published';
      page.publishedAt = new Date();
      page.updatedBy = actor.userId as unknown as typeof page.updatedBy;
      page.markModified('draftMeta');
      page.markModified('publishedMeta');
      page.markModified('draftSections');
      page.markModified('publishedSections');
      page.markModified('seo');
      await page.save();

      const nextVer = await nextVersionNumber('page', String(page._id));
      await CmsVersionModel.create({
        entityType: 'page',
        entityId: String(page._id),
        versionNumber: nextVer,
        snapshot: clonePlain(version.snapshot),
        changeSummary: `Rolled back to v${version.versionNumber}: ${version.changeSummary}`,
        publishedBy: actor.userId as unknown as undefined,
        publishedAt: new Date(),
      });

      const routePath = page.slug === 'home' ? '/' : `/${page.slug}`;
      await triggerFrontendRevalidation(this.env, {
        tags: ['cms-pages', 'cms-bootstrap', `cms-page:${page.slug}`],
        paths: ['/', routePath],
      });

      await page.populate('updatedBy', 'email fullName');
      return {
        rolledBackEntityType: 'page' as const,
        restoredVersionNumber: version.versionNumber,
        newVersionNumber: nextVer,
        page: mapAdminPageDto(page),
      };
    }

    if (version.entityType === 'site_settings') {
      const settings = await getOrCreateSiteSettings();
      const restoredData = clonePlain(version.snapshot) as unknown as CmsSiteSettingsData;
      settings.draftData = clonePlain(restoredData);
      settings.publishedData = clonePlain(restoredData);
      settings.status = 'published';
      settings.publishedAt = new Date();
      settings.updatedBy = actor.userId as unknown as typeof settings.updatedBy;
      settings.markModified('draftData');
      settings.markModified('publishedData');
      await settings.save();

      const nextVer = await nextVersionNumber('site_settings', 'global');
      await CmsVersionModel.create({
        entityType: 'site_settings',
        entityId: 'global',
        versionNumber: nextVer,
        snapshot: clonePlain(version.snapshot),
        changeSummary: `Rolled back global settings to v${version.versionNumber}`,
        publishedBy: actor.userId as unknown as undefined,
        publishedAt: new Date(),
      });

      await triggerFrontendRevalidation(this.env, {
        tags: ['cms-bootstrap', 'cms-pages', 'cms-products'],
        paths: ['/'],
      });

      await settings.populate('updatedBy', 'email fullName');
      return {
        rolledBackEntityType: 'site_settings' as const,
        restoredVersionNumber: version.versionNumber,
        newVersionNumber: nextVer,
        siteSettings: mapSiteSettingsDto(settings),
      };
    }

    throw new AppError(
      400,
      'UNSUPPORTED_ROLLBACK_TYPE',
      `Rollback is not supported for entity type ${version.entityType}`,
    );
  }

  async createPreviewToken(pageSlug: string, actor: CmsActorContext) {
    const cleanSlug = pageSlug.replace(/^\/+/, '').trim() || 'home';
    const { token, expiresInSeconds } = signCmsPreviewToken(this.env, {
      pageSlug: cleanSlug,
      issuedBy: actor.userId,
      actorEmail: actor.email,
    });
    const baseUrl = this.env.NEXT_PUBLIC_FRONTEND_URL.replace(/\/+$/, '');
    const previewUrl = `${baseUrl}/preview?slug=${encodeURIComponent(cleanSlug)}&token=${encodeURIComponent(token)}`;
    return { token, expiresInSeconds, pageSlug: cleanSlug, previewUrl };
  }

  async listFaqs() {
    const faqs = await CmsFaqModel.find({}).sort({ sortOrder: 1, createdAt: 1 });
    return faqs.map((f) => ({
      id: String(f._id),
      question: f.question,
      answer: f.answer,
      category: f.category,
      sortOrder: f.sortOrder,
      isPublished: f.isPublished,
      updatedAt: (f.get('updatedAt') as Date | undefined)?.toISOString() ?? null,
    }));
  }

  async createFaq(input: CmsFaqUpsertInput, actor: CmsActorContext) {
    if (input.isPublished && !hasPermission(actor.permissions, PERMISSIONS.CMS_PUBLISH)) {
      throw new AppError(403, 'FORBIDDEN', 'Role lacks cms:publish permission to publish FAQs');
    }
    const created = await CmsFaqModel.create(input);
    if (created.isPublished) {
      await triggerFrontendRevalidation(this.env, { tags: ['cms-faqs', 'cms-pages'], paths: ['/'] });
    }
    return {
      id: String(created._id),
      question: created.question,
      answer: created.answer,
      category: created.category,
      sortOrder: created.sortOrder,
      isPublished: created.isPublished,
    };
  }

  async updateFaq(
    faqId: string,
    input: Partial<CmsFaqUpsertInput>,
    actor: CmsActorContext,
  ) {
    const faq = await CmsFaqModel.findById(faqId);
    if (!faq) {
      throw new AppError(404, 'FAQ_NOT_FOUND', 'FAQ not found');
    }
    if (
      input.isPublished !== undefined &&
      input.isPublished !== faq.isPublished &&
      !hasPermission(actor.permissions, PERMISSIONS.CMS_PUBLISH)
    ) {
      throw new AppError(403, 'FORBIDDEN', 'Role lacks cms:publish permission to change FAQ publish state');
    }
    Object.assign(faq, input);
    await faq.save();
    await triggerFrontendRevalidation(this.env, { tags: ['cms-faqs', 'cms-pages'], paths: ['/'] });
    return {
      id: String(faq._id),
      question: faq.question,
      answer: faq.answer,
      category: faq.category,
      sortOrder: faq.sortOrder,
      isPublished: faq.isPublished,
    };
  }

  async deleteFaq(faqId: string) {
    const faq = await CmsFaqModel.findById(faqId);
    if (!faq) {
      throw new AppError(404, 'FAQ_NOT_FOUND', 'FAQ not found');
    }
    await faq.deleteOne();
    await triggerFrontendRevalidation(this.env, { tags: ['cms-faqs', 'cms-pages'], paths: ['/'] });
    return { deleted: true, id: faqId };
  }
}
