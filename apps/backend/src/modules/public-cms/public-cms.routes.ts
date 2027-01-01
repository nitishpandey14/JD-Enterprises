import { Router } from 'express';
import {
  filterVerifiedCredentials,
  type PublicCmsPageView,
  type PublicProductView,
} from '@jd/shared';
import {
  CategoryModel,
  CmsFaqModel,
  CmsPageModel,
  CmsSiteSettingsModel,
  DEFAULT_SITE_SETTINGS_DATA,
  ProductModel,
  type CmsPageDocument,
  type ProductDocument,
} from '@jd/database';
import type { AppEnv } from '../../config/env.js';
import { AppError } from '../../middleware/errorHandler.js';
import { createStorageService } from '../../services/storage.service.js';
import { verifyCmsPreviewToken } from '../../utils/preview-token.js';
import { escapeRegExp } from '../admin-media/media-usage.service.js';

function mapPublicPage(page: CmsPageDocument, useDraft = false): PublicCmsPageView {
  const meta = useDraft
    ? page.draftMeta ?? {
        title: page.title,
        pageHeading: page.pageHeading,
        subheading: page.subheading,
        visibility: page.visibility,
        seo: {
          title: page.seo?.title,
          description: page.seo?.description,
          ogImageUrl: page.seo?.ogImageUrl,
        },
      }
    : page.publishedMeta ?? {
        title: page.title,
        pageHeading: page.pageHeading,
        subheading: page.subheading,
        visibility: page.visibility,
        seo: {
          title: page.seo?.title,
          description: page.seo?.description,
          ogImageUrl: page.seo?.ogImageUrl,
        },
      };

  const rawSections = useDraft ? page.draftSections ?? [] : page.publishedSections ?? [];
  const visibleSections = [...rawSections]
    .filter((s) => s.enabled !== false)
    .sort((a, b) => a.order - b.order);

  return {
    id: String(page._id),
    slug: page.slug,
    template: page.template,
    title: meta.title,
    pageHeading: meta.pageHeading,
    subheading: meta.subheading,
    sections: visibleSections,
    seo: {
      title: meta.seo?.title,
      description: meta.seo?.description,
      ogImageUrl: meta.seo?.ogImageUrl,
    },
    publishedAt: page.publishedAt ? page.publishedAt.toISOString() : null,
  };
}

function mapPublicProduct(doc: ProductDocument): PublicProductView {
  const categoryObj = doc.categoryId as unknown as {
    _id?: unknown;
    name?: string;
    slug?: string;
  } | null;

  return {
    id: String(doc._id),
    slug: doc.slug,
    sku: doc.sku,
    category:
      categoryObj && categoryObj.name
        ? {
            id: String(categoryObj._id),
            name: categoryObj.name,
            slug: categoryObj.slug ?? '',
          }
        : null,
    name: doc.name,
    tagline: doc.tagline,
    shortDescription: doc.shortDescription,
    description: doc.description,
    origin: doc.origin,
    hsCodeNote: doc.hsCodeNote,
    grades: doc.grades ?? [],
    varieties: doc.varieties ?? [],
    specifications: doc.specifications ?? [],
    packagingOptions: doc.packagingOptions ?? [],
    moq: doc.moq,
    images: (doc.images ?? []).map((img) => ({
      mediaAssetId: img.mediaAssetId ? String(img.mediaAssetId) : null,
      url: img.url,
      alt: img.alt,
      isPrimary: img.isPrimary,
    })),
    status: doc.status,
    visibility: doc.visibility,
    featured: doc.featured,
    seo: doc.seo ?? {},
    publishedAt: doc.publishedAt ? doc.publishedAt.toISOString() : null,
    updatedAt: (doc.get('updatedAt') as Date | undefined)?.toISOString(),
  };
}

export function createPublicCmsRouter(env: AppEnv): Router {
  const router = Router();
  const storage = createStorageService(env);

  router.get('/cms/bootstrap', async (req, res, next) => {
    try {
      const settingsDoc = await CmsSiteSettingsModel.findOne({ key: 'global' });
      const rawPublished = settingsDoc?.publishedData ?? DEFAULT_SITE_SETTINGS_DATA;

      const publishedPages = await CmsPageModel.find({
        status: 'published',
        visibility: 'public',
      })
        .select('slug title template isSystemPage publishedAt')
        .sort({ isSystemPage: -1, slug: 1 });

      const cleanNavigation = [...(rawPublished.navigation ?? [])]
        .filter((item) => item.enabled !== false)
        .sort((a, b) => a.order - b.order);

      const cleanHeroSlider = [...(rawPublished.heroSlider ?? [])]
        .filter((slide) => slide.enabled !== false)
        .sort((a, b) => a.order - b.order);

      res.setHeader('Cache-Control', 'public, s-maxage=30, stale-while-revalidate=60');
      res.status(200).json({
        success: true,
        data: {
          header: rawPublished.header,
          footer: rawPublished.footer,
          navigation: cleanNavigation,
          heroSlider: cleanHeroSlider,
          themeAndBranding: rawPublished.themeAndBranding,
          contactAndSocial: rawPublished.contactAndSocial,
          companyCredentials: filterVerifiedCredentials(rawPublished.companyCredentials),
          publishedPages: publishedPages.map((p) => ({
            id: String(p._id),
            slug: p.slug,
            title: p.title,
            template: p.template,
            isSystemPage: p.isSystemPage,
            publishedAt: p.publishedAt ? p.publishedAt.toISOString() : null,
          })),
          publishedAt: settingsDoc?.publishedAt ? settingsDoc.publishedAt.toISOString() : null,
        },
        meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/cms/pages', async (req, res, next) => {
    try {
      const pages = await CmsPageModel.find({
        status: 'published',
        visibility: 'public',
      }).sort({ isSystemPage: -1, slug: 1 });

      res.setHeader('Cache-Control', 'public, s-maxage=30, stale-while-revalidate=60');
      res.status(200).json({
        success: true,
        data: pages.map((p) => mapPublicPage(p, false)),
        meta: {
          total: pages.length,
          requestId: typeof req.id === 'string' ? req.id : undefined,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/cms/preview', async (req, res, next) => {
    try {
      const token = typeof req.query.token === 'string' ? req.query.token : '';
      if (!token) {
        throw new AppError(401, 'MISSING_PREVIEW_TOKEN', 'Preview token is required');
      }
      const claims = verifyCmsPreviewToken(env, token);
      const requestedSlug =
        typeof req.query.slug === 'string' && req.query.slug.trim()
          ? req.query.slug.trim().replace(/^\/+/, '').toLowerCase()
          : claims.pageSlug;

      const [settingsDoc, pageDoc] = await Promise.all([
        CmsSiteSettingsModel.findOne({ key: 'global' }),
        CmsPageModel.findOne({ slug: requestedSlug }),
      ]);

      if (!pageDoc) {
        throw new AppError(404, 'CMS_PAGE_NOT_FOUND', `Page "${requestedSlug}" was not found`);
      }

      const draftSettings = settingsDoc?.draftData ?? DEFAULT_SITE_SETTINGS_DATA;
      const cleanNavigation = [...(draftSettings.navigation ?? [])]
        .filter((item) => item.enabled !== false)
        .sort((a, b) => a.order - b.order);
      const cleanHeroSlider = [...(draftSettings.heroSlider ?? [])]
        .filter((slide) => slide.enabled !== false)
        .sort((a, b) => a.order - b.order);

      res.setHeader('Cache-Control', 'private, no-store');
      res.status(200).json({
        success: true,
        data: {
          previewMode: true,
          issuedBy: claims.actorEmail,
          bootstrap: {
            header: draftSettings.header,
            footer: draftSettings.footer,
            navigation: cleanNavigation,
            heroSlider: cleanHeroSlider,
            themeAndBranding: draftSettings.themeAndBranding,
            contactAndSocial: draftSettings.contactAndSocial,
            companyCredentials: filterVerifiedCredentials(draftSettings.companyCredentials),
          },
          page: mapPublicPage(pageDoc, true),
        },
        meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
      });
    } catch (err) {
      next(err);
    }
  });

  router.get(
    '/cms/pages/*',
    async (req, res, next) => {
      try {
        const rawWildcard = (req.params as unknown as Record<string, string | string[] | undefined>)[0];
        const wildcard = Array.isArray(rawWildcard) ? rawWildcard.join('/') : (rawWildcard ?? '');
        const slug = wildcard.replace(/^\/+|\/+$/g, '').toLowerCase() || 'home';

      const page = await CmsPageModel.findOne({
        slug,
        status: 'published',
        visibility: 'public',
      });

      if (!page) {
        throw new AppError(404, 'CMS_PAGE_NOT_FOUND', `Published page "${slug}" was not found`);
      }

      res.setHeader('Cache-Control', 'public, s-maxage=30, stale-while-revalidate=60');
      res.status(200).json({
        success: true,
        data: mapPublicPage(page, false),
        meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/cms/faqs', async (req, res, next) => {
    try {
      const faqs = await CmsFaqModel.find({ isPublished: true }).sort({
        sortOrder: 1,
        createdAt: 1,
      });

      res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=120');
      res.status(200).json({
        success: true,
        data: faqs.map((f) => ({
          id: String(f._id),
          question: f.question,
          answer: f.answer,
          category: f.category,
          sortOrder: f.sortOrder,
        })),
        meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/categories', async (req, res, next) => {
    try {
      const categories = await CategoryModel.find({ isActive: true }).sort({
        sortOrder: 1,
        name: 1,
      });
      res.status(200).json({
        success: true,
        data: categories.map((c) => ({
          id: String(c._id),
          name: c.name,
          slug: c.slug,
          description: c.description,
        })),
        meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/products', async (req, res, next) => {
    try {
      const filter: Record<string, unknown> = {
        status: 'published',
        visibility: 'public',
      };

      if (req.query.featured === 'true') {
        filter.featured = true;
      }

      if (typeof req.query.category === 'string' && req.query.category.trim()) {
        const cat = await CategoryModel.findOne({
          slug: req.query.category.trim().toLowerCase(),
          isActive: true,
        });
        if (!cat) {
          res.status(200).json({
            success: true,
            data: [],
            meta: { total: 0, requestId: typeof req.id === 'string' ? req.id : undefined },
          });
          return;
        }
        filter.categoryId = cat._id;
      }

      if (typeof req.query.search === 'string' && req.query.search.trim()) {
        const pattern = new RegExp(escapeRegExp(req.query.search.trim()), 'i');
        filter.$or = [{ name: pattern }, { shortDescription: pattern }, { origin: pattern }];
      }

      const docs = await ProductModel.find(filter)
        .populate('categoryId', 'name slug')
        .sort({ featured: -1, updatedAt: -1 });

      res.setHeader('Cache-Control', 'public, s-maxage=30, stale-while-revalidate=60');
      res.status(200).json({
        success: true,
        data: docs.map(mapPublicProduct),
        meta: {
          total: docs.length,
          requestId: typeof req.id === 'string' ? req.id : undefined,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/products/:slug', async (req, res, next) => {
    try {
      const slug = req.params.slug.trim().toLowerCase();
      const doc = await ProductModel.findOne({
        slug,
        status: 'published',
        visibility: 'public',
      }).populate('categoryId', 'name slug');

      if (!doc) {
        throw new AppError(404, 'PRODUCT_NOT_FOUND', `Published product "${slug}" was not found`);
      }

      res.setHeader('Cache-Control', 'public, s-maxage=30, stale-while-revalidate=60');
      res.status(200).json({
        success: true,
        data: mapPublicProduct(doc),
        meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/media/*', async (req, res, next) => {
    try {
      const rawMediaParam = (req.params as unknown as Record<string, string | string[] | undefined>)[0];
      const rawKey = Array.isArray(rawMediaParam) ? rawMediaParam.join('/') : (rawMediaParam ?? '');
      const result = await storage.readPublicObject(rawKey);
      if (req.headers['if-none-match'] === `"${result.etag}"`) {
        res.status(304).end();
        return;
      }

      res.setHeader('Content-Type', result.contentType);
      res.setHeader('ETag', `"${result.etag}"`);
      res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.status(200).send(result.buffer);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
