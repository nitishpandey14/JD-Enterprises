import { Router } from 'express';
import { z } from 'zod';
import { PERMISSIONS } from '@jd/shared';
import { MediaAssetModel } from '@jd/database';
import { mediaAssetUpdateSchema, objectIdSchema, paginationQuerySchema } from '@jd/validators';
import type { AppEnv } from '../../config/env.js';
import { authenticate } from '../../middleware/auth.js';
import { requireMfaComplete, requirePermissions } from '../../middleware/authorize.js';
import { AppError } from '../../middleware/errorHandler.js';
import { uploadSingleImage } from '../../middleware/upload.js';
import { validateRequest } from '../../middleware/validate.js';
import { recordAuditEvent } from '../../services/audit.service.js';
import { createStorageService } from '../../services/storage.service.js';
import { triggerFrontendRevalidation } from '../../services/revalidate.service.js';
import {
  computeMediaUsageMap,
  escapeRegExp,
  replaceMediaUrlAcrossEntities,
} from './media-usage.service.js';

const mediaQuerySchema = paginationQuerySchema.extend({
  folder: z.string().trim().max(80).optional(),
  mimeType: z.string().trim().max(80).optional(),
});

const idParamSchema = z.object({ id: objectIdSchema });

function parseUploadMetadata(body: Record<string, unknown>, fallbackName: string) {
  const title =
    typeof body.title === 'string' && body.title.trim().length > 0
      ? body.title.trim().slice(0, 180)
      : fallbackName.slice(0, 180);
  const altText =
    typeof body.altText === 'string' && body.altText.trim().length > 0
      ? body.altText.trim().slice(0, 240)
      : title.slice(0, 240);
  const folder =
    typeof body.folder === 'string' && body.folder.trim().length > 0
      ? body.folder.trim().toLowerCase().slice(0, 80)
      : 'cms';

  let tags: string[] = [];
  if (typeof body.tags === 'string' && body.tags.trim().length > 0) {
    try {
      const parsed = JSON.parse(body.tags);
      if (Array.isArray(parsed)) {
        tags = parsed.map((t) => String(t).trim()).filter(Boolean).slice(0, 12);
      }
    } catch {
      tags = body.tags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 12);
    }
  } else if (Array.isArray(body.tags)) {
    tags = body.tags.map((t) => String(t).trim()).filter(Boolean).slice(0, 12);
  }

  return { title, altText, folder, tags };
}

export function createAdminMediaRouter(env: AppEnv): Router {
  const router = Router();
  const storage = createStorageService(env);

  router.use(authenticate(env));
  router.use(requireMfaComplete());

  router.get(
    '/',
    requirePermissions(PERMISSIONS.MEDIA_READ),
    validateRequest({ query: mediaQuerySchema }),
    async (req, res, next) => {
      try {
        const { page, limit, search, sortOrder, folder, mimeType } =
          req.query as unknown as z.infer<typeof mediaQuerySchema>;

        const filter: Record<string, unknown> = {};
        if (folder && folder !== 'all') {
          filter.folder = folder;
        }
        if (mimeType && mimeType !== 'all') {
          filter.mimeType = mimeType;
        }
        if (search) {
          const pattern = new RegExp(escapeRegExp(search), 'i');
          filter.$or = [{ title: pattern }, { altText: pattern }, { tags: pattern }];
        }

        const total = await MediaAssetModel.countDocuments(filter);
        const docs = await MediaAssetModel.find(filter)
          .sort({ createdAt: sortOrder === 'asc' ? 1 : -1 })
          .skip((page - 1) * limit)
          .limit(limit);

        const usageMap = await computeMediaUsageMap(
          docs.map((d) => ({ id: String(d._id), publicUrl: d.publicUrl })),
        );

        const data = docs.map((doc) => {
          const id = String(doc._id);
          return {
            id,
            title: doc.title,
            folder: doc.folder,
            tags: doc.tags,
            altText: doc.altText,
            storageDriver: doc.storageDriver,
            storageKey: doc.storageKey,
            publicUrl: doc.publicUrl,
            mimeType: doc.mimeType,
            sizeBytes: doc.sizeBytes,
            width: doc.width,
            height: doc.height,
            usageReferences: usageMap.get(id) ?? [],
            uploadedBy: doc.uploadedBy ? String(doc.uploadedBy) : null,
            createdAt: doc.get('createdAt'),
            updatedAt: doc.get('updatedAt'),
          };
        });

        res.status(200).json({
          success: true,
          data,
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
    '/upload',
    requirePermissions(PERMISSIONS.MEDIA_WRITE),
    uploadSingleImage('file'),
    async (req, res, next) => {
      try {
        const file = req.file!;
        const meta = parseUploadMetadata((req.body ?? {}) as Record<string, unknown>, file.originalname);

        const stored = await storage.uploadObject({
          scope: 'public',
          folder: meta.folder,
          originalFilename: file.originalname,
          buffer: file.buffer,
          contentType: file.mimetype,
        });

        const asset = await MediaAssetModel.create({
          title: meta.title,
          folder: meta.folder,
          tags: meta.tags,
          altText: meta.altText,
          storageDriver: stored.storageDriver,
          storageKey: stored.storageKey,
          publicUrl: stored.publicUrl,
          mimeType: file.mimetype,
          sizeBytes: stored.sizeBytes,
          usageReferences: [],
          uploadedBy: req.auth?.userId ?? null,
        });

        await recordAuditEvent({
          req,
          action: 'cms.media.upload',
          resourceType: 'media_asset',
          resourceId: String(asset._id),
          changes: {
            title: asset.title,
            folder: asset.folder,
            mimeType: asset.mimeType,
            sizeBytes: asset.sizeBytes,
            storageDriver: asset.storageDriver,
          },
        });

        res.status(201).json({
          success: true,
          data: {
            id: String(asset._id),
            title: asset.title,
            folder: asset.folder,
            tags: asset.tags,
            altText: asset.altText,
            storageDriver: asset.storageDriver,
            storageKey: asset.storageKey,
            publicUrl: asset.publicUrl,
            mimeType: asset.mimeType,
            sizeBytes: asset.sizeBytes,
            usageReferences: [],
            createdAt: asset.get('createdAt'),
          },
          meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/:id/replace',
    requirePermissions(PERMISSIONS.MEDIA_WRITE),
    validateRequest({ params: idParamSchema }),
    uploadSingleImage('file'),
    async (req, res, next) => {
      try {
        const asset = await MediaAssetModel.findById(req.params.id);
        if (!asset) {
          throw new AppError(404, 'MEDIA_NOT_FOUND', 'Media asset not found');
        }

        const file = req.file!;
        const oldUrl = asset.publicUrl;
        const stored = await storage.overwriteObject(asset.storageKey, file.buffer, file.mimetype);

        asset.storageDriver = stored.storageDriver;
        asset.publicUrl = stored.publicUrl;
        asset.mimeType = file.mimetype;
        asset.sizeBytes = stored.sizeBytes;
        if (typeof req.body?.altText === 'string' && req.body.altText.trim().length > 0) {
          asset.altText = req.body.altText.trim().slice(0, 240);
        }
        await asset.save();

        if (oldUrl !== stored.publicUrl) {
          await replaceMediaUrlAcrossEntities(oldUrl, stored.publicUrl);
        }

        await triggerFrontendRevalidation(env, {
          tags: ['cms-bootstrap', 'cms-pages', 'cms-products'],
          paths: ['/'],
        });

        await recordAuditEvent({
          req,
          action: 'cms.media.replace',
          resourceType: 'media_asset',
          resourceId: String(asset._id),
          changes: {
            oldUrl,
            newUrl: stored.publicUrl,
            mimeType: file.mimetype,
            sizeBytes: stored.sizeBytes,
          },
        });

        const usageMap = await computeMediaUsageMap([
          { id: String(asset._id), publicUrl: asset.publicUrl },
        ]);

        res.status(200).json({
          success: true,
          data: {
            id: String(asset._id),
            title: asset.title,
            folder: asset.folder,
            tags: asset.tags,
            altText: asset.altText,
            storageDriver: asset.storageDriver,
            storageKey: asset.storageKey,
            publicUrl: asset.publicUrl,
            mimeType: asset.mimeType,
            sizeBytes: asset.sizeBytes,
            usageReferences: usageMap.get(String(asset._id)) ?? [],
            updatedAt: asset.get('updatedAt'),
          },
          meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch(
    '/:id',
    requirePermissions(PERMISSIONS.MEDIA_WRITE),
    validateRequest({ params: idParamSchema, body: mediaAssetUpdateSchema }),
    async (req, res, next) => {
      try {
        const asset = await MediaAssetModel.findById(req.params.id);
        if (!asset) {
          throw new AppError(404, 'MEDIA_NOT_FOUND', 'Media asset not found');
        }

        if (req.body.title !== undefined) asset.title = req.body.title;
        if (req.body.altText !== undefined) asset.altText = req.body.altText;
        if (req.body.folder !== undefined) asset.folder = req.body.folder;
        if (req.body.tags !== undefined) asset.tags = req.body.tags;
        await asset.save();

        await recordAuditEvent({
          req,
          action: 'cms.media.update',
          resourceType: 'media_asset',
          resourceId: String(asset._id),
          changes: req.body,
        });

        const usageMap = await computeMediaUsageMap([
          { id: String(asset._id), publicUrl: asset.publicUrl },
        ]);

        res.status(200).json({
          success: true,
          data: {
            id: String(asset._id),
            title: asset.title,
            folder: asset.folder,
            tags: asset.tags,
            altText: asset.altText,
            storageDriver: asset.storageDriver,
            storageKey: asset.storageKey,
            publicUrl: asset.publicUrl,
            mimeType: asset.mimeType,
            sizeBytes: asset.sizeBytes,
            usageReferences: usageMap.get(String(asset._id)) ?? [],
            updatedAt: asset.get('updatedAt'),
          },
          meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.delete(
    '/:id',
    requirePermissions(PERMISSIONS.MEDIA_DELETE),
    validateRequest({ params: idParamSchema }),
    async (req, res, next) => {
      try {
        const asset = await MediaAssetModel.findById(req.params.id);
        if (!asset) {
          throw new AppError(404, 'MEDIA_NOT_FOUND', 'Media asset not found');
        }

        const usageMap = await computeMediaUsageMap([
          { id: String(asset._id), publicUrl: asset.publicUrl },
        ]);
        const refs = usageMap.get(String(asset._id)) ?? [];

        if (refs.length > 0) {
          throw new AppError(
            409,
            'MEDIA_IN_USE',
            `Cannot delete media asset while referenced by ${refs.length} active item(s): ${refs.map((r) => r.label).join('; ')}`,
            refs.map((r) => ({
              field: r.entityType,
              message: `${r.label} (${r.entityId})`,
            })),
          );
        }

        await storage.deleteObject(asset.storageKey);
        await asset.deleteOne();

        const mediaId = String(req.params.id);
        await recordAuditEvent({
          req,
          action: 'cms.media.delete',
          resourceType: 'media_asset',
          resourceId: mediaId,
          changes: { title: asset.title, storageKey: asset.storageKey },
        });

        res.status(200).json({
          success: true,
          data: { deleted: true, id: mediaId },
          meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
