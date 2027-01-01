import { Router } from 'express';
import type { ApiSuccessResponse, HealthPayload } from '@jd/shared';
import {
  SCHEMA_COLLECTION_NAMES,
  getDatabaseConnectionState,
  pingDatabase,
} from '@jd/database';
import type { AppEnv } from '../../config/env.js';

export function createHealthRouter(env: AppEnv): Router {
  const router = Router();

  router.get('/health', async (req, res) => {
    const connState = env.MONGODB_URI ? getDatabaseConnectionState() : 'not_configured';
    let dbHealthy = connState === 'connected';
    let latencyMs: number | undefined;

    if (dbHealthy) {
      try {
        const ping = await pingDatabase();
        dbHealthy = ping.ok;
        latencyMs = ping.latencyMs;
      } catch {
        dbHealthy = false;
      }
    }

    const status: HealthPayload['status'] =
      !env.MONGODB_URI || dbHealthy ? 'ok' : 'degraded';

    const data: HealthPayload = {
      service: 'jd-enterprises-backend',
      status,
      version: '1.0.0',
      timestamp: new Date().toISOString(),
      database: {
        status: env.MONGODB_URI ? (dbHealthy ? 'connected' : 'disconnected') : 'not_configured',
      },
    };

    const body: ApiSuccessResponse<HealthPayload> = {
      success: true,
      data,
      meta: {
        page: 1,
        limit: 1,
        total: 1,
        totalPages: 1,
        requestId: typeof req.id === 'string' ? req.id : undefined,
        databaseMode: env.databaseMode,
        latencyMs,
      },
    };

    res.status(status === 'ok' ? 200 : 503).json(body);
  });

  router.get('/ready', async (_req, res) => {
    if (!env.MONGODB_URI) {
      res.status(200).json({
        success: true,
        data: {
          ready: true,
          database: 'not_configured',
          mode: env.databaseMode,
        },
      });
      return;
    }

    let ok = false;
    try {
      const ping = await pingDatabase();
      ok = ping.ok;
    } catch {
      ok = false;
    }

    res.status(ok ? 200 : 503).json({
      success: ok,
      data: {
        ready: ok,
        database: ok ? 'connected' : 'disconnected',
        mode: env.databaseMode,
      },
    });
  });

  router.get('/docs', (req, res) => {
    res.status(200).json({
      success: true,
      data: {
        title: 'JD Enterprises Export Platform REST API',
        version: 'v1',
        basePath: '/api/v1',
        collectionsRegistered: SCHEMA_COLLECTION_NAMES,
        endpoints: [
          { method: 'GET', path: '/api/v1/health', auth: 'public' },
          { method: 'GET', path: '/api/v1/ready', auth: 'public' },
          { method: 'GET', path: '/api/v1/docs', auth: 'public' },
          { method: 'GET', path: '/api/v1/auth/csrf', auth: 'public' },
          { method: 'POST', path: '/api/v1/auth/login', auth: 'public' },
          { method: 'POST', path: '/api/v1/auth/mfa/verify', auth: 'challenge' },
          { method: 'POST', path: '/api/v1/auth/mfa/setup', auth: 'authenticated' },
          { method: 'POST', path: '/api/v1/auth/mfa/verify-setup', auth: 'authenticated' },
          { method: 'POST', path: '/api/v1/auth/refresh', auth: 'refresh_cookie' },
          { method: 'POST', path: '/api/v1/auth/logout', auth: 'public_or_cookie' },
          { method: 'POST', path: '/api/v1/auth/logout-all', auth: 'authenticated' },
          { method: 'GET', path: '/api/v1/auth/me', auth: 'authenticated' },
          { method: 'POST', path: '/api/v1/auth/forgot-password', auth: 'public' },
          { method: 'POST', path: '/api/v1/auth/reset-password', auth: 'public' },
          { method: 'POST', path: '/api/v1/auth/change-password', auth: 'authenticated' },
          { method: 'GET', path: '/api/v1/admin/users', auth: 'users:read + MFA' },
          { method: 'POST', path: '/api/v1/admin/users', auth: 'users:manage + MFA' },
          { method: 'PATCH', path: '/api/v1/admin/users/:id/status', auth: 'users:manage + MFA' },
          { method: 'PATCH', path: '/api/v1/admin/users/:id/role', auth: 'roles:manage + MFA' },
          { method: 'GET', path: '/api/v1/admin/users/:id/sessions', auth: 'sessions:revoke + MFA' },
          { method: 'DELETE', path: '/api/v1/admin/users/:id/sessions', auth: 'sessions:revoke + MFA' },
          { method: 'POST', path: '/api/v1/admin/users/:id/mfa/reset', auth: 'users:manage + MFA' },
          { method: 'GET', path: '/api/v1/admin/roles', auth: 'users:read + MFA' },
          { method: 'PATCH', path: '/api/v1/admin/roles/:id', auth: 'roles:manage + MFA' },
          { method: 'GET', path: '/api/v1/admin/audit-logs', auth: 'audit:read + MFA' },
          { method: 'GET', path: '/api/v1/public/cms/bootstrap', auth: 'public' },
          { method: 'GET', path: '/api/v1/public/cms/pages', auth: 'public' },
          { method: 'GET', path: '/api/v1/public/cms/pages/:slug', auth: 'public' },
          { method: 'GET', path: '/api/v1/public/cms/preview', auth: 'preview_token' },
          { method: 'GET', path: '/api/v1/public/cms/faqs', auth: 'public' },
          { method: 'GET', path: '/api/v1/public/categories', auth: 'public' },
          { method: 'GET', path: '/api/v1/public/products', auth: 'public' },
          { method: 'GET', path: '/api/v1/public/products/:slug', auth: 'public' },
          { method: 'GET', path: '/api/v1/public/media/:key', auth: 'public' },
          { method: 'GET', path: '/api/v1/admin/products', auth: 'products:read + MFA' },
          { method: 'POST', path: '/api/v1/admin/products', auth: 'products:write + MFA' },
          { method: 'PATCH', path: '/api/v1/admin/products/:id', auth: 'products:write + MFA' },
          { method: 'POST', path: '/api/v1/admin/products/:id/publish', auth: 'products:publish + MFA' },
          { method: 'POST', path: '/api/v1/admin/products/:id/archive', auth: 'products:publish + MFA' },
          { method: 'POST', path: '/api/v1/admin/products/:id/restore', auth: 'products:write + MFA' },
          { method: 'GET', path: '/api/v1/admin/cms/overview', auth: 'cms:read + MFA' },
          { method: 'GET', path: '/api/v1/admin/cms/pages', auth: 'cms:read + MFA' },
          { method: 'POST', path: '/api/v1/admin/cms/pages', auth: 'cms:edit_draft + MFA' },
          { method: 'PATCH', path: '/api/v1/admin/cms/pages/:id/draft', auth: 'cms:edit_draft|cms:seo_write + MFA' },
          { method: 'POST', path: '/api/v1/admin/cms/pages/:id/publish', auth: 'cms:publish + MFA' },
          { method: 'GET', path: '/api/v1/admin/cms/site-settings', auth: 'cms:read + MFA' },
          { method: 'PATCH', path: '/api/v1/admin/cms/site-settings/draft', auth: 'cms:edit_draft|cms:branding_write + MFA' },
          { method: 'POST', path: '/api/v1/admin/cms/site-settings/publish', auth: 'cms:publish + MFA' },
          { method: 'GET', path: '/api/v1/admin/cms/versions', auth: 'cms:read + MFA' },
          { method: 'POST', path: '/api/v1/admin/cms/versions/:id/rollback', auth: 'cms:rollback + MFA' },
          { method: 'GET', path: '/api/v1/admin/media', auth: 'media:read + MFA' },
          { method: 'POST', path: '/api/v1/admin/media/upload', auth: 'media:write + MFA' },
          { method: 'POST', path: '/api/v1/admin/media/:id/replace', auth: 'media:write + MFA' },
          { method: 'DELETE', path: '/api/v1/admin/media/:id', auth: 'media:delete + MFA' },
          { method: 'POST', path: '/api/v1/public/enquiries', auth: 'public' },
          { method: 'POST', path: '/api/v1/public/enquiries/attachments', auth: 'public' },
          { method: 'GET', path: '/api/v1/admin/crm/dashboard', auth: 'enquiries:read + MFA' },
          { method: 'GET', path: '/api/v1/admin/crm/enquiries', auth: 'enquiries:read + MFA' },
          { method: 'GET', path: '/api/v1/admin/crm/enquiries/export', auth: 'enquiries:read + crm:export + MFA' },
          { method: 'POST', path: '/api/v1/admin/crm/enquiries/:id/assign', auth: 'enquiries:assign + MFA' },
          { method: 'POST', path: '/api/v1/admin/crm/enquiries/:id/convert-to-buyer', auth: 'buyers:write + MFA' },
          { method: 'GET', path: '/api/v1/admin/crm/buyers', auth: 'buyers:read + MFA' },
          { method: 'GET', path: '/api/v1/portal/profile', auth: 'buyer' },
          { method: 'GET', path: '/api/v1/portal/enquiries', auth: 'buyer' },
          { method: 'GET', path: '/api/v1/admin/quotations/dashboard', auth: 'quotations:read + MFA' },
          { method: 'GET/POST', path: '/api/v1/admin/rfqs', auth: 'rfqs:read|write + MFA' },
          { method: 'POST', path: '/api/v1/admin/rfqs/from-enquiry/:enquiryId', auth: 'rfqs:write + MFA' },
          { method: 'GET/POST/PATCH', path: '/api/v1/admin/quotations', auth: 'quotations:read|write + MFA' },
          { method: 'POST', path: '/api/v1/admin/quotations/:id/send', auth: 'quotations:write + MFA' },
          { method: 'POST', path: '/api/v1/admin/quotations/:id/revise', auth: 'quotations:write + MFA' },
          { method: 'GET', path: '/api/v1/admin/quotations/:id/pdf', auth: 'quotations:read + MFA' },
          { method: 'GET/POST', path: '/api/v1/portal/rfqs', auth: 'buyer' },
          { method: 'GET', path: '/api/v1/portal/quotations', auth: 'buyer' },
          { method: 'GET', path: '/api/v1/portal/quotations/:id/pdf', auth: 'buyer' },
          { method: 'POST', path: '/api/v1/portal/quotations/:id/respond', auth: 'buyer' },
          { method: 'GET', path: '/api/v1/admin/orders/dashboard', auth: 'orders:read|reports:read + MFA' },
          { method: 'GET', path: '/api/v1/admin/orders/export', auth: 'orders:read + orders:export + MFA' },
          { method: 'GET/POST', path: '/api/v1/admin/orders', auth: 'orders:read|write + MFA' },
          { method: 'POST', path: '/api/v1/admin/orders/from-quotation/:quotationId', auth: 'orders:write + MFA' },
          { method: 'GET/PATCH', path: '/api/v1/admin/orders/:id', auth: 'orders:read|write + MFA' },
          { method: 'PATCH', path: '/api/v1/admin/orders/:id/status', auth: 'orders:write + MFA' },
          { method: 'PATCH', path: '/api/v1/admin/orders/:id/assign', auth: 'orders:assign + MFA' },
          { method: 'POST', path: '/api/v1/admin/orders/:id/notes', auth: 'orders:write + MFA' },
          { method: 'POST', path: '/api/v1/admin/orders/:id/payments', auth: 'payments:write + MFA' },
          { method: 'PATCH', path: '/api/v1/admin/orders/:id/payments/:paymentId/verify', auth: 'payments:write + MFA' },
          { method: 'GET/POST', path: '/api/v1/admin/orders/:id/pdf', auth: 'orders:read|write + MFA' },
          { method: 'POST', path: '/api/v1/admin/orders/:id/documents', auth: 'orders:write|documents:write + MFA' },
          { method: 'GET', path: '/api/v1/admin/orders/:id/documents/:docId/download', auth: 'orders:read|documents:read + MFA' },
          { method: 'GET', path: '/api/v1/portal/orders', auth: 'buyer' },
          { method: 'GET', path: '/api/v1/portal/orders/:id', auth: 'buyer' },
          { method: 'GET', path: '/api/v1/portal/orders/:id/pdf', auth: 'buyer' },
          { method: 'GET', path: '/api/v1/portal/orders/:id/documents/:docId/download', auth: 'buyer' },
          { method: 'GET/POST', path: '/api/v1/admin/suppliers', auth: 'suppliers:read|write + MFA' },
          { method: 'GET/PATCH', path: '/api/v1/admin/suppliers/:id', auth: 'suppliers:read|write + MFA' },
          { method: 'POST', path: '/api/v1/admin/suppliers/:id/verify', auth: 'suppliers:verify + MFA' },
          { method: 'POST/PATCH/DELETE', path: '/api/v1/admin/suppliers/:id/products', auth: 'suppliers:write + MFA' },
          { method: 'GET', path: '/api/v1/admin/procurement/dashboard', auth: 'procurements:read + MFA' },
          { method: 'GET/POST', path: '/api/v1/admin/procurement/requests', auth: 'procurements:read|write + MFA' },
          { method: 'POST', path: '/api/v1/admin/procurement/requests/:id/approve', auth: 'procurements:approve + MFA' },
          { method: 'GET/POST', path: '/api/v1/admin/procurement/quotations', auth: 'procurements:read|write + MFA' },
          { method: 'GET', path: '/api/v1/admin/procurement/quotations/compare', auth: 'procurements:read + MFA' },
          { method: 'GET/POST', path: '/api/v1/admin/procurement/purchase-orders', auth: 'procurements:read|write + MFA' },
          { method: 'POST', path: '/api/v1/admin/procurement/purchase-orders/:id/approve', auth: 'procurements:approve + MFA' },
          { method: 'GET/POST', path: '/api/v1/admin/procurement/purchase-orders/:id/pdf', auth: 'procurements:read|write + MFA' },
          { method: 'POST', path: '/api/v1/admin/procurement/purchase-orders/:id/payments', auth: 'payments:write + MFA' },
          { method: 'POST', path: '/api/v1/admin/procurement/purchase-orders/:id/goods-receipts', auth: 'procurements:write|inventory:write + MFA' },
          { method: 'POST', path: '/api/v1/admin/procurement/goods-receipts/:id/inspect', auth: 'procurements:write|inventory:write + MFA' },
          { method: 'GET', path: '/api/v1/admin/procurement/inventory', auth: 'inventory:read|procurements:read + MFA' },
        ],
      },
      meta: {
        page: 1,
        limit: 1,
        total: 1,
        totalPages: 1,
        requestId: typeof req.id === 'string' ? req.id : undefined,
      },
    });
  });

  return router;
}
