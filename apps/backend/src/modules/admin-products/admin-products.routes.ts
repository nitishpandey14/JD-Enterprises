import { Router } from 'express';
import { z } from 'zod';
import { PERMISSIONS } from '@jd/shared';
import { CategoryModel, ProductModel, type ProductDocument } from '@jd/database';
import {
  categoryUpsertSchema,
  objectIdSchema,
  productAdminQuerySchema,
  productUpdateSchema,
  productUpsertSchema,
} from '@jd/validators';
import type { AppEnv } from '../../config/env.js';
import { authenticate } from '../../middleware/auth.js';
import { hasPermission, requireMfaComplete, requirePermissions } from '../../middleware/authorize.js';
import { AppError } from '../../middleware/errorHandler.js';
import { validateRequest } from '../../middleware/validate.js';
import { recordAuditEvent } from '../../services/audit.service.js';
import { triggerFrontendRevalidation } from '../../services/revalidate.service.js';
import { escapeRegExp } from '../admin-media/media-usage.service.js';

const idParamSchema = z.object({ id: objectIdSchema });
const categoryPatchSchema = categoryUpsertSchema.partial();

export function mapProductDto(doc: ProductDocument) {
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
    categoryId: categoryObj && categoryObj._id ? String(categoryObj._id) : String(doc.categoryId),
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
    archivedAt: doc.archivedAt ? doc.archivedAt.toISOString() : null,
    updatedAt: (doc.get('updatedAt') as Date | undefined)?.toISOString() ?? null,
    createdAt: (doc.get('createdAt') as Date | undefined)?.toISOString() ?? null,
  };
}

export function createAdminProductsRouter(env: AppEnv): Router {
  const router = Router();

  router.use(authenticate(env));
  router.use(requireMfaComplete());

  router.get(
    '/categories',
    requirePermissions(PERMISSIONS.PRODUCTS_READ),
    async (req, res, next) => {
      try {
        const categories = await CategoryModel.find({}).sort({ sortOrder: 1, name: 1 });
        res.status(200).json({
          success: true,
          data: categories.map((c) => ({
            id: String(c._id),
            name: c.name,
            slug: c.slug,
            description: c.description,
            isActive: c.isActive,
            sortOrder: c.sortOrder,
          })),
          meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/categories',
    requirePermissions(PERMISSIONS.PRODUCTS_WRITE),
    validateRequest({ body: categoryUpsertSchema }),
    async (req, res, next) => {
      try {
        const exists = await CategoryModel.findOne({ slug: req.body.slug });
        if (exists) {
          throw new AppError(409, 'DUPLICATE_SLUG', `Category slug "${req.body.slug}" already exists`);
        }

        const created = await CategoryModel.create(req.body);
        await recordAuditEvent({
          req,
          action: 'cms.category.create',
          resourceType: 'category',
          resourceId: String(created._id),
          changes: req.body,
        });

        res.status(201).json({
          success: true,
          data: {
            id: String(created._id),
            name: created.name,
            slug: created.slug,
            description: created.description,
            isActive: created.isActive,
            sortOrder: created.sortOrder,
          },
          meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch(
    '/categories/:id',
    requirePermissions(PERMISSIONS.PRODUCTS_WRITE),
    validateRequest({ params: idParamSchema, body: categoryPatchSchema }),
    async (req, res, next) => {
      try {
        const category = await CategoryModel.findById(req.params.id);
        if (!category) {
          throw new AppError(404, 'CATEGORY_NOT_FOUND', 'Category not found');
        }
        if (req.body.slug && req.body.slug !== category.slug) {
          const dup = await CategoryModel.findOne({ slug: req.body.slug });
          if (dup) {
            throw new AppError(409, 'DUPLICATE_SLUG', `Category slug "${req.body.slug}" already exists`);
          }
        }
        Object.assign(category, req.body);
        await category.save();

        await recordAuditEvent({
          req,
          action: 'cms.category.update',
          resourceType: 'category',
          resourceId: String(category._id),
          changes: req.body,
        });

        res.status(200).json({
          success: true,
          data: {
            id: String(category._id),
            name: category.name,
            slug: category.slug,
            description: category.description,
            isActive: category.isActive,
            sortOrder: category.sortOrder,
          },
          meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/products',
    requirePermissions(PERMISSIONS.PRODUCTS_READ),
    validateRequest({ query: productAdminQuerySchema }),
    async (req, res, next) => {
      try {
        const { page, limit, search, sortOrder, status, category, featured } =
          req.query as unknown as z.infer<typeof productAdminQuerySchema>;

        const filter: Record<string, unknown> = {};
        if (status !== 'all') {
          filter.status = status;
        }
        if (featured !== undefined) {
          filter.featured = featured;
        }
        if (category && category !== 'all') {
          const cat = await CategoryModel.findOne({ slug: category });
          if (cat) {
            filter.categoryId = cat._id;
          } else {
            res.status(200).json({
              success: true,
              data: [],
              meta: { page, limit, total: 0, totalPages: 1 },
            });
            return;
          }
        }
        if (search) {
          const pattern = new RegExp(escapeRegExp(search), 'i');
          filter.$or = [
            { name: pattern },
            { slug: pattern },
            { origin: pattern },
            { shortDescription: pattern },
          ];
        }

        const total = await ProductModel.countDocuments(filter);
        const docs = await ProductModel.find(filter)
          .populate('categoryId', 'name slug')
          .sort({ featured: -1, updatedAt: sortOrder === 'asc' ? 1 : -1 })
          .skip((page - 1) * limit)
          .limit(limit);

        res.status(200).json({
          success: true,
          data: docs.map(mapProductDto),
          meta: {
            page,
            limit,
            total,
            totalPages: Math.max(1, Math.ceil(total / limit)),
            requestId: typeof req.id === 'string' ? req.id : undefined,
          },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/products',
    requirePermissions(PERMISSIONS.PRODUCTS_WRITE),
    validateRequest({ body: productUpsertSchema }),
    async (req, res, next) => {
      try {
        if (
          req.body.status === 'published' &&
          !hasPermission(req.auth?.permissions ?? [], PERMISSIONS.PRODUCTS_PUBLISH)
        ) {
          throw new AppError(
            403,
            'FORBIDDEN',
            'Role lacks products:publish permission to publish products directly',
          );
        }

        const category = await CategoryModel.findOne({ slug: req.body.categorySlug });
        if (!category) {
          throw new AppError(400, 'INVALID_CATEGORY', `Category "${req.body.categorySlug}" was not found`);
        }

        const dup = await ProductModel.findOne({ slug: req.body.slug });
        if (dup) {
          throw new AppError(409, 'DUPLICATE_SLUG', `Product slug "${req.body.slug}" already exists`);
        }

        const created = await ProductModel.create({
          name: req.body.name,
          slug: req.body.slug,
          sku: req.body.sku,
          categoryId: category._id,
          tagline: req.body.tagline,
          shortDescription: req.body.shortDescription,
          description: req.body.description,
          origin: req.body.origin,
          hsCodeNote: req.body.hsCodeNote,
          grades: req.body.grades,
          varieties: req.body.varieties,
          specifications: req.body.specifications,
          packagingOptions: req.body.packagingOptions,
          moq: req.body.moq,
          images: req.body.images,
          status: req.body.status,
          visibility: req.body.visibility,
          featured: req.body.featured,
          seo: req.body.seo ?? {},
          publishedAt: req.body.status === 'published' ? new Date() : null,
          createdBy: req.auth?.userId ?? null,
          updatedBy: req.auth?.userId ?? null,
        });

        await created.populate('categoryId', 'name slug');

        await recordAuditEvent({
          req,
          action: 'cms.product.create',
          resourceType: 'product',
          resourceId: String(created._id),
          changes: { slug: created.slug, name: created.name, status: created.status },
        });

        if (created.status === 'published') {
          await triggerFrontendRevalidation(env, {
            tags: ['cms-products', 'cms-bootstrap'],
            paths: ['/', '/products', `/products/${created.slug}`],
          });
        }

        res.status(201).json({
          success: true,
          data: mapProductDto(created),
          meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/products/:id',
    requirePermissions(PERMISSIONS.PRODUCTS_READ),
    validateRequest({ params: idParamSchema }),
    async (req, res, next) => {
      try {
        const doc = await ProductModel.findById(req.params.id).populate('categoryId', 'name slug');
        if (!doc) {
          throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Product not found');
        }

        res.status(200).json({
          success: true,
          data: mapProductDto(doc),
          meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch(
    '/products/:id',
    requirePermissions(PERMISSIONS.PRODUCTS_WRITE),
    validateRequest({ params: idParamSchema, body: productUpdateSchema }),
    async (req, res, next) => {
      try {
        const product = await ProductModel.findById(req.params.id);
        if (!product) {
          throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Product not found');
        }

        if (
          req.body.status === 'published' &&
          product.status !== 'published' &&
          !hasPermission(req.auth?.permissions ?? [], PERMISSIONS.PRODUCTS_PUBLISH)
        ) {
          throw new AppError(
            403,
            'FORBIDDEN',
            'Role lacks products:publish permission to publish products',
          );
        }

        if (req.body.slug && req.body.slug !== product.slug) {
          const dup = await ProductModel.findOne({ slug: req.body.slug });
          if (dup) {
            throw new AppError(409, 'DUPLICATE_SLUG', `Product slug "${req.body.slug}" already exists`);
          }
          product.slug = req.body.slug;
        }

        if (req.body.categorySlug) {
          const cat = await CategoryModel.findOne({ slug: req.body.categorySlug });
          if (!cat) {
            throw new AppError(400, 'INVALID_CATEGORY', `Category "${req.body.categorySlug}" was not found`);
          }
          product.categoryId = cat._id;
        }

        const editableFields = [
          'name',
          'sku',
          'tagline',
          'shortDescription',
          'description',
          'origin',
          'hsCodeNote',
          'grades',
          'varieties',
          'specifications',
          'packagingOptions',
          'moq',
          'images',
          'visibility',
          'featured',
          'seo',
          'status',
        ] as const;

        for (const field of editableFields) {
          if (req.body[field] !== undefined) {
            product.set(field, req.body[field]);
          }
        }

        if (req.body.status === 'published' && !product.publishedAt) {
          product.publishedAt = new Date();
          product.archivedAt = null;
        } else if (req.body.status === 'archived') {
          product.archivedAt = new Date();
        }
        product.updatedBy = req.auth?.userId as unknown as typeof product.updatedBy;

        await product.save();
        await product.populate('categoryId', 'name slug');

        await recordAuditEvent({
          req,
          action: 'cms.product.update',
          resourceType: 'product',
          resourceId: String(product._id),
          changes: { slug: product.slug, fields: Object.keys(req.body) },
        });

        if (product.status === 'published') {
          await triggerFrontendRevalidation(env, {
            tags: ['cms-products', 'cms-bootstrap'],
            paths: ['/', '/products', `/products/${product.slug}`],
          });
        }

        res.status(200).json({
          success: true,
          data: mapProductDto(product),
          meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/products/:id/publish',
    requirePermissions(PERMISSIONS.PRODUCTS_PUBLISH),
    validateRequest({ params: idParamSchema }),
    async (req, res, next) => {
      try {
        const product = await ProductModel.findById(req.params.id);
        if (!product) {
          throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Product not found');
        }

        product.status = 'published';
        product.publishedAt = new Date();
        product.archivedAt = null;
        product.updatedBy = req.auth?.userId as unknown as typeof product.updatedBy;
        await product.save();
        await product.populate('categoryId', 'name slug');

        await triggerFrontendRevalidation(env, {
          tags: ['cms-products', 'cms-bootstrap'],
          paths: ['/', '/products', `/products/${product.slug}`],
        });

        await recordAuditEvent({
          req,
          action: 'cms.product.publish',
          resourceType: 'product',
          resourceId: String(product._id),
          changes: { slug: product.slug, visibility: product.visibility },
        });

        res.status(200).json({
          success: true,
          data: mapProductDto(product),
          meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/products/:id/unpublish',
    requirePermissions(PERMISSIONS.PRODUCTS_PUBLISH),
    validateRequest({ params: idParamSchema }),
    async (req, res, next) => {
      try {
        const product = await ProductModel.findById(req.params.id);
        if (!product) {
          throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Product not found');
        }

        product.status = 'draft';
        product.updatedBy = req.auth?.userId as unknown as typeof product.updatedBy;
        await product.save();
        await product.populate('categoryId', 'name slug');

        await triggerFrontendRevalidation(env, {
          tags: ['cms-products', 'cms-bootstrap'],
          paths: ['/', '/products', `/products/${product.slug}`],
        });

        await recordAuditEvent({
          req,
          action: 'cms.product.unpublish',
          resourceType: 'product',
          resourceId: String(product._id),
          changes: { slug: product.slug },
        });

        res.status(200).json({
          success: true,
          data: mapProductDto(product),
          meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/products/:id/archive',
    requirePermissions(PERMISSIONS.PRODUCTS_PUBLISH),
    validateRequest({ params: idParamSchema }),
    async (req, res, next) => {
      try {
        const product = await ProductModel.findById(req.params.id);
        if (!product) {
          throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Product not found');
        }

        product.status = 'archived';
        product.archivedAt = new Date();
        product.updatedBy = req.auth?.userId as unknown as typeof product.updatedBy;
        await product.save();
        await product.populate('categoryId', 'name slug');

        await triggerFrontendRevalidation(env, {
          tags: ['cms-products', 'cms-bootstrap'],
          paths: ['/', '/products', `/products/${product.slug}`],
        });

        await recordAuditEvent({
          req,
          action: 'cms.product.archive',
          resourceType: 'product',
          resourceId: String(product._id),
          changes: { slug: product.slug },
        });

        res.status(200).json({
          success: true,
          data: mapProductDto(product),
          meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/products/:id/restore',
    requirePermissions(PERMISSIONS.PRODUCTS_WRITE),
    validateRequest({ params: idParamSchema }),
    async (req, res, next) => {
      try {
        const product = await ProductModel.findById(req.params.id);
        if (!product) {
          throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Product not found');
        }

        product.status = 'draft';
        product.archivedAt = null;
        product.updatedBy = req.auth?.userId as unknown as typeof product.updatedBy;
        await product.save();
        await product.populate('categoryId', 'name slug');

        await recordAuditEvent({
          req,
          action: 'cms.product.restore',
          resourceType: 'product',
          resourceId: String(product._id),
          changes: { slug: product.slug },
        });

        res.status(200).json({
          success: true,
          data: mapProductDto(product),
          meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
