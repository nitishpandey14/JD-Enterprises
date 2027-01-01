import {
  CmsPageModel,
  CmsSiteSettingsModel,
  MediaAssetModel,
  ProductModel,
  type MediaUsageRef,
} from '@jd/database';

function addUniqueRef(map: Map<string, MediaUsageRef>, ref: MediaUsageRef): void {
  const dedupeKey = `${ref.entityType}:${ref.entityId}`;
  if (!map.has(dedupeKey)) {
    map.set(dedupeKey, ref);
  }
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function replaceUrlDeep<T>(value: T, oldUrl: string, newUrl: string): { updated: T; changed: boolean } {
  if (typeof value === 'string') {
    if (value === oldUrl) {
      return { updated: newUrl as unknown as T, changed: true };
    }
    return { updated: value, changed: false };
  }

  if (Array.isArray(value)) {
    let anyChanged = false;
    const mapped = value.map((item) => {
      const res = replaceUrlDeep(item, oldUrl, newUrl);
      if (res.changed) anyChanged = true;
      return res.updated;
    });
    return { updated: mapped as unknown as T, changed: anyChanged };
  }

  if (value !== null && typeof value === 'object' && !(value instanceof Date)) {
    let anyChanged = false;
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      const res = replaceUrlDeep(v, oldUrl, newUrl);
      if (res.changed) anyChanged = true;
      out[k] = res.updated;
    }
    return { updated: out as T, changed: anyChanged };
  }

  return { updated: value, changed: false };
}

/**
 * Computes live usage references for all provided assets (or one asset)
 * across Products, CMS Pages (draft/published sections + OG images), and Site Settings.
 */
export async function computeMediaUsageMap(
  assets: Array<{ id: string; publicUrl: string }>,
): Promise<Map<string, MediaUsageRef[]>> {
  const result = new Map<string, MediaUsageRef[]>();
  if (assets.length === 0) {
    return result;
  }

  const [products, pages, siteSettings] = await Promise.all([
    ProductModel.find({}).select('name slug images').lean(),
    CmsPageModel.find({})
      .select('title slug draftMeta publishedMeta seo draftSections publishedSections')
      .lean(),
    CmsSiteSettingsModel.findOne({ key: 'global' }).lean(),
  ]);

  const settingsDraftJson = siteSettings ? JSON.stringify(siteSettings.draftData ?? {}) : '';
  const settingsPublishedJson = siteSettings ? JSON.stringify(siteSettings.publishedData ?? {}) : '';

  const pageBlobs = pages.map((page) => ({
    id: String(page._id),
    label: `Page: ${page.title} (/${page.slug === 'home' ? '' : page.slug})`,
    json: JSON.stringify({
      draftMeta: page.draftMeta,
      publishedMeta: page.publishedMeta,
      seo: page.seo,
      draftSections: page.draftSections,
      publishedSections: page.publishedSections,
    }),
  }));

  for (const asset of assets) {
    const refs = new Map<string, MediaUsageRef>();

    for (const product of products) {
      const images = product.images ?? [];
      const matches = images.some(
        (img) =>
          (img.mediaAssetId && String(img.mediaAssetId) === asset.id) ||
          img.url === asset.publicUrl,
      );
      if (matches) {
        addUniqueRef(refs, {
          entityType: 'product',
          entityId: String(product._id),
          label: `Product: ${product.name}`,
        });
      }
    }

    for (const page of pageBlobs) {
      if (
        (asset.publicUrl && page.json.includes(asset.publicUrl)) ||
        page.json.includes(asset.id)
      ) {
        addUniqueRef(refs, {
          entityType: 'page',
          entityId: page.id,
          label: page.label,
        });
      }
    }

    if (
      asset.publicUrl &&
      (settingsDraftJson.includes(asset.publicUrl) ||
        settingsPublishedJson.includes(asset.publicUrl))
    ) {
      addUniqueRef(refs, {
        entityType: 'site_settings',
        entityId: 'global',
        label: 'Site Header / Hero Slider / Theme Branding',
      });
    }

    result.set(asset.id, Array.from(refs.values()));
  }

  return result;
}

export async function replaceMediaUrlAcrossEntities(
  oldUrl: string,
  newUrl: string,
): Promise<void> {
  if (!oldUrl || !newUrl || oldUrl === newUrl) {
    return;
  }

  const [products, pages, settings] = await Promise.all([
    ProductModel.find({ 'images.url': oldUrl }),
    CmsPageModel.find({}),
    CmsSiteSettingsModel.findOne({ key: 'global' }),
  ]);

  for (const product of products) {
    let changed = false;
    for (const image of product.images) {
      if (image.url === oldUrl) {
        image.url = newUrl;
        changed = true;
      }
    }
    if (changed) {
      await product.save();
    }
  }

  for (const page of pages) {
    const raw = JSON.stringify({
      draftMeta: page.draftMeta,
      publishedMeta: page.publishedMeta,
      seo: page.seo,
      draftSections: page.draftSections,
      publishedSections: page.publishedSections,
    });
    if (!raw.includes(oldUrl)) continue;

    if (page.draftMeta) {
      const res = replaceUrlDeep(page.draftMeta, oldUrl, newUrl);
      if (res.changed) page.draftMeta = res.updated;
    }
    if (page.publishedMeta) {
      const res = replaceUrlDeep(page.publishedMeta, oldUrl, newUrl);
      if (res.changed) page.publishedMeta = res.updated;
    }
    if (page.seo) {
      const res = replaceUrlDeep(page.seo, oldUrl, newUrl);
      if (res.changed) page.seo = res.updated;
    }
    const draftSecRes = replaceUrlDeep(page.draftSections, oldUrl, newUrl);
    if (draftSecRes.changed) {
      page.draftSections = draftSecRes.updated;
      page.markModified('draftSections');
    }
    const pubSecRes = replaceUrlDeep(page.publishedSections, oldUrl, newUrl);
    if (pubSecRes.changed) {
      page.publishedSections = pubSecRes.updated;
      page.markModified('publishedSections');
    }
    page.markModified('draftMeta');
    page.markModified('publishedMeta');
    page.markModified('seo');
    await page.save();
  }

  if (settings) {
    const draftRes = replaceUrlDeep(settings.draftData, oldUrl, newUrl);
    const pubRes = replaceUrlDeep(settings.publishedData, oldUrl, newUrl);
    if (draftRes.changed || pubRes.changed) {
      settings.draftData = draftRes.updated;
      settings.publishedData = pubRes.updated;
      settings.markModified('draftData');
      settings.markModified('publishedData');
      await settings.save();
    }
  }
}

export async function refreshAssetUsageInDb(assetId: string): Promise<MediaUsageRef[]> {
  const asset = await MediaAssetModel.findById(assetId);
  if (!asset) return [];
  const usageMap = await computeMediaUsageMap([{ id: String(asset._id), publicUrl: asset.publicUrl }]);
  const refs = usageMap.get(String(asset._id)) ?? [];
  asset.usageReferences = refs;
  await asset.save();
  return refs;
}

export { escapeRegExp };
