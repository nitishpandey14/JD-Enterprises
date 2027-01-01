import { Router, type Request } from 'express';
import { z } from 'zod';
import { PERMISSIONS } from '@jd/shared';
import {
  cmsFaqUpsertSchema,
  cmsPageCreateSchema,
  cmsPageDraftUpdateSchema,
  cmsPublishBodySchema,
  cmsSiteSettingsDraftUpdateSchema,
  objectIdSchema,
  paginationQuerySchema,
} from '@jd/validators';
import type { AppEnv } from '../../config/env.js';
import { authenticate } from '../../middleware/auth.js';
import {
  requireAnyPermission,
  requireMfaComplete,
  requirePermissions,
} from '../../middleware/authorize.js';
import { validateRequest } from '../../middleware/validate.js';
import { recordAuditEvent } from '../../services/audit.service.js';
import { AdminCmsService, type CmsActorContext } from './admin-cms.service.js';

const idParamSchema = z.object({ id: objectIdSchema });
const faqPatchSchema = cmsFaqUpsertSchema.partial();

const versionsQuerySchema = paginationQuerySchema.extend({
  entityType: z.enum(['page', 'site_settings', 'navigation', 'theme', 'faq']).optional(),
  entityId: z.string().trim().max(80).optional(),
});

const previewRequestSchema = z.object({
  pageSlug: z.string().trim().max(120).default('home'),
});

function actorFromReq(req: Request): CmsActorContext {
  return {
    userId: req.auth!.userId,
    email: req.auth!.email,
    permissions: req.auth!.permissions,
  };
}

export function createAdminCmsRouter(env: AppEnv): Router {
  const router = Router();
  const cmsService = new AdminCmsService(env);

  router.use(authenticate(env));
  router.use(requireMfaComplete());

  router.get(
    '/overview',
    requirePermissions(PERMISSIONS.CMS_READ),
    async (req, res, next) => {
      try {
        const data = await cmsService.getOverview();
        res.status(200).json({
          success: true,
          data,
          meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/pages',
    requirePermissions(PERMISSIONS.CMS_READ),
    async (req, res, next) => {
      try {
        const status = typeof req.query.status === 'string' ? req.query.status : undefined;
        const data = await cmsService.listPages(status);
        res.status(200).json({
          success: true,
          data,
          meta: {
            total: data.length,
            requestId: typeof req.id === 'string' ? req.id : undefined,
          },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/pages/:id',
    requirePermissions(PERMISSIONS.CMS_READ),
    validateRequest({ params: idParamSchema }),
    async (req, res, next) => {
      try {
        const data = await cmsService.getPageById(String(req.params.id));
        res.status(200).json({
          success: true,
          data,
          meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/pages',
    requirePermissions(PERMISSIONS.CMS_EDIT_DRAFT),
    validateRequest({ body: cmsPageCreateSchema }),
    async (req, res, next) => {
      try {
        const created = await cmsService.createPage(req.body, actorFromReq(req));
        await recordAuditEvent({
          req,
          action: 'cms.page.create',
          resourceType: 'cms_page',
          resourceId: created.id,
          changes: { slug: created.slug, title: created.title },
        });
        res.status(201).json({
          success: true,
          data: created,
          meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/pages/:id/duplicate',
    requirePermissions(PERMISSIONS.CMS_EDIT_DRAFT),
    validateRequest({ params: idParamSchema }),
    async (req, res, next) => {
      try {
        const pageId = String(req.params.id);
        const duplicated = await cmsService.duplicatePage(pageId, actorFromReq(req));
        await recordAuditEvent({
          req,
          action: 'cms.page.duplicate',
          resourceType: 'cms_page',
          resourceId: duplicated.id,
          changes: { sourcePageId: pageId, slug: duplicated.slug },
        });
        res.status(201).json({
          success: true,
          data: duplicated,
          meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch(
    '/pages/:id/draft',
    requireAnyPermission(PERMISSIONS.CMS_EDIT_DRAFT, PERMISSIONS.CMS_SEO_WRITE),
    validateRequest({ params: idParamSchema, body: cmsPageDraftUpdateSchema }),
    async (req, res, next) => {
      try {
        const updated = await cmsService.updatePageDraft(
          String(req.params.id),
          req.body,
          actorFromReq(req),
        );
        await recordAuditEvent({
          req,
          action: 'cms.page.draft_update',
          resourceType: 'cms_page',
          resourceId: updated.id,
          changes: { slug: updated.slug, fields: Object.keys(req.body) },
        });
        res.status(200).json({
          success: true,
          data: updated,
          meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/pages/:id/publish',
    requirePermissions(PERMISSIONS.CMS_PUBLISH),
    validateRequest({ params: idParamSchema, body: cmsPublishBodySchema }),
    async (req, res, next) => {
      try {
        const result = await cmsService.publishPage(
          String(req.params.id),
          req.body.changeSummary,
          actorFromReq(req),
        );
        await recordAuditEvent({
          req,
          action: 'cms.page.publish',
          resourceType: 'cms_page',
          resourceId: result.page.id,
          changes: {
            slug: result.page.slug,
            versionNumber: result.version.versionNumber,
            changeSummary: req.body.changeSummary,
          },
        });
        res.status(200).json({
          success: true,
          data: result,
          meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/pages/:id/archive',
    requireAnyPermission(PERMISSIONS.CMS_PUBLISH, PERMISSIONS.CMS_PAGES_DELETE),
    validateRequest({ params: idParamSchema }),
    async (req, res, next) => {
      try {
        const updated = await cmsService.archivePage(String(req.params.id), actorFromReq(req));
        await recordAuditEvent({
          req,
          action: 'cms.page.archive',
          resourceType: 'cms_page',
          resourceId: updated.id,
          changes: { slug: updated.slug },
        });
        res.status(200).json({
          success: true,
          data: updated,
          meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/pages/:id/restore',
    requirePermissions(PERMISSIONS.CMS_PUBLISH),
    validateRequest({ params: idParamSchema }),
    async (req, res, next) => {
      try {
        const updated = await cmsService.restorePage(String(req.params.id), actorFromReq(req));
        await recordAuditEvent({
          req,
          action: 'cms.page.restore',
          resourceType: 'cms_page',
          resourceId: updated.id,
          changes: { slug: updated.slug },
        });
        res.status(200).json({
          success: true,
          data: updated,
          meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.delete(
    '/pages/:id',
    requirePermissions(PERMISSIONS.CMS_PAGES_DELETE),
    validateRequest({ params: idParamSchema }),
    async (req, res, next) => {
      try {
        const pageId = String(req.params.id);
        const deleted = await cmsService.deleteCustomPage(pageId);
        await recordAuditEvent({
          req,
          action: 'cms.page.delete',
          resourceType: 'cms_page',
          resourceId: pageId,
          changes: { slug: deleted.slug },
        });
        res.status(200).json({
          success: true,
          data: deleted,
          meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/site-settings',
    requirePermissions(PERMISSIONS.CMS_READ),
    async (req, res, next) => {
      try {
        const data = await cmsService.getSiteSettings();
        res.status(200).json({
          success: true,
          data,
          meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch(
    '/site-settings/draft',
    requireAnyPermission(
      PERMISSIONS.CMS_EDIT_DRAFT,
      PERMISSIONS.CMS_BRANDING_WRITE,
      PERMISSIONS.CREDENTIALS_VERIFY,
    ),
    validateRequest({ body: cmsSiteSettingsDraftUpdateSchema }),
    async (req, res, next) => {
      try {
        const data = await cmsService.updateSiteSettingsDraft(req.body, actorFromReq(req));
        await recordAuditEvent({
          req,
          action: 'cms.site_settings.draft_update',
          resourceType: 'cms_site_settings',
          resourceId: 'global',
          changes: { sections: Object.keys(req.body) },
        });
        res.status(200).json({
          success: true,
          data,
          meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/site-settings/reset-branding',
    requirePermissions(PERMISSIONS.CMS_BRANDING_WRITE),
    async (req, res, next) => {
      try {
        const data = await cmsService.resetBrandingDraft(actorFromReq(req));
        await recordAuditEvent({
          req,
          action: 'cms.site_settings.branding_reset',
          resourceType: 'cms_site_settings',
          resourceId: 'global',
          changes: { resetToDefault: true },
        });
        res.status(200).json({
          success: true,
          data,
          meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/site-settings/publish',
    requirePermissions(PERMISSIONS.CMS_PUBLISH),
    validateRequest({ body: cmsPublishBodySchema }),
    async (req, res, next) => {
      try {
        const result = await cmsService.publishSiteSettings(
          req.body.changeSummary,
          actorFromReq(req),
        );
        await recordAuditEvent({
          req,
          action: 'cms.site_settings.publish',
          resourceType: 'cms_site_settings',
          resourceId: 'global',
          changes: {
            versionNumber: result.version.versionNumber,
            changeSummary: req.body.changeSummary,
          },
        });
        res.status(200).json({
          success: true,
          data: result,
          meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/publish-all',
    requirePermissions(PERMISSIONS.CMS_PUBLISH),
    validateRequest({ body: cmsPublishBodySchema }),
    async (req, res, next) => {
      try {
        const result = await cmsService.publishAllPending(
          req.body.changeSummary,
          actorFromReq(req),
        );
        await recordAuditEvent({
          req,
          action: 'cms.publish_all',
          resourceType: 'cms_site_settings',
          resourceId: 'global',
          changes: { publishedCount: result.publishedCount, changeSummary: req.body.changeSummary },
        });
        res.status(200).json({
          success: true,
          data: result,
          meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/versions',
    requirePermissions(PERMISSIONS.CMS_READ),
    validateRequest({ query: versionsQuerySchema }),
    async (req, res, next) => {
      try {
        const { page, limit, entityType, entityId } =
          req.query as unknown as z.infer<typeof versionsQuerySchema>;
        const result = await cmsService.listVersions(entityType, entityId, page, limit);
        res.status(200).json({
          success: true,
          data: result.data,
          meta: {
            ...result.meta,
            requestId: typeof req.id === 'string' ? req.id : undefined,
          },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/versions/:id/rollback',
    requirePermissions(PERMISSIONS.CMS_ROLLBACK),
    validateRequest({ params: idParamSchema }),
    async (req, res, next) => {
      try {
        const versionId = String(req.params.id);
        const result = await cmsService.rollbackVersion(versionId, actorFromReq(req));
        await recordAuditEvent({
          req,
          action: 'cms.version.rollback',
          resourceType: result.rolledBackEntityType === 'page' ? 'cms_page' : 'cms_site_settings',
          resourceId: versionId,
          changes: {
            restoredVersionNumber: result.restoredVersionNumber,
            newVersionNumber: result.newVersionNumber,
          },
        });
        res.status(200).json({
          success: true,
          data: result,
          meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/preview-token',
    requirePermissions(PERMISSIONS.CMS_PREVIEW),
    validateRequest({ body: previewRequestSchema }),
    async (req, res, next) => {
      try {
        const result = await cmsService.createPreviewToken(req.body.pageSlug, actorFromReq(req));
        res.status(200).json({
          success: true,
          data: result,
          meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/faqs',
    requirePermissions(PERMISSIONS.CMS_READ),
    async (req, res, next) => {
      try {
        const data = await cmsService.listFaqs();
        res.status(200).json({
          success: true,
          data,
          meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/faqs',
    requirePermissions(PERMISSIONS.CMS_EDIT_DRAFT),
    validateRequest({ body: cmsFaqUpsertSchema }),
    async (req, res, next) => {
      try {
        const data = await cmsService.createFaq(req.body, actorFromReq(req));
        await recordAuditEvent({
          req,
          action: 'cms.faq.create',
          resourceType: 'cms_faq',
          resourceId: data.id,
          changes: { question: data.question, isPublished: data.isPublished },
        });
        res.status(201).json({
          success: true,
          data,
          meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch(
    '/faqs/:id',
    requirePermissions(PERMISSIONS.CMS_EDIT_DRAFT),
    validateRequest({ params: idParamSchema, body: faqPatchSchema }),
    async (req, res, next) => {
      try {
        const data = await cmsService.updateFaq(String(req.params.id), req.body, actorFromReq(req));
        await recordAuditEvent({
          req,
          action: 'cms.faq.update',
          resourceType: 'cms_faq',
          resourceId: data.id,
          changes: req.body,
        });
        res.status(200).json({
          success: true,
          data,
          meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.delete(
    '/faqs/:id',
    requireAnyPermission(PERMISSIONS.CMS_PUBLISH, PERMISSIONS.CMS_PAGES_DELETE),
    validateRequest({ params: idParamSchema }),
    async (req, res, next) => {
      try {
        const faqId = String(req.params.id);
        const deleted = await cmsService.deleteFaq(faqId);
        await recordAuditEvent({
          req,
          action: 'cms.faq.delete',
          resourceType: 'cms_faq',
          resourceId: faqId,
          changes: {},
        });
        res.status(200).json({
          success: true,
          data: deleted,
          meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
