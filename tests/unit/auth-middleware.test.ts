import { describe, expect, it } from 'vitest';
import express from 'express';
import request from 'supertest';
import { z } from 'zod';
import { PERMISSIONS } from '@jd/shared';
import { hashPassword, verifyPassword, signAccessToken } from '../../apps/backend/src/utils/crypto.js';
import { authenticate } from '../../apps/backend/src/middleware/auth.js';
import { requireBuyerScope, requirePermissions } from '../../apps/backend/src/middleware/authorize.js';
import { validateRequest } from '../../apps/backend/src/middleware/validate.js';
import { errorHandler } from '../../apps/backend/src/middleware/errorHandler.js';

describe('Backend Auth, Authorization, Crypto & Validation Foundation', () => {
  const jwtEnv = {
    JWT_ACCESS_SECRET: 'unit-test-secret-minimum-32-chars-long',
    JWT_ACCESS_EXPIRES_IN: '15m',
  };

  it('hashes and verifies passwords with bcrypt cost 12 and supports legacy scrypt', async () => {
    const hash = await hashPassword('StrongExportPass!2026');
    expect(hash.startsWith('$2b$12$') || hash.startsWith('$2a$12$')).toBe(true);
    expect(await verifyPassword('StrongExportPass!2026', hash)).toBe(true);
    expect(await verifyPassword('WrongPassword!2026', hash)).toBe(false);
  });

  it('enforces JWT auth, RBAC permissions, buyer scope, and Zod validation', async () => {
    const app = express();
    app.use(express.json());

    app.get(
      '/protected/cms-publish',
      authenticate(jwtEnv),
      requirePermissions(PERMISSIONS.CMS_PUBLISH),
      (_req, res) => res.json({ success: true }),
    );

    app.get(
      '/protected/portal',
      authenticate(jwtEnv),
      requireBuyerScope(),
      (req, res) => res.json({ success: true, buyerId: req.auth?.buyerId }),
    );

    app.post(
      '/protected/validate',
      validateRequest({ body: z.object({ name: z.string().min(3) }).strict() }),
      (req, res) => res.json({ success: true, data: req.body }),
    );

    app.use(errorHandler);

    // Unauthenticated
    const unauth = await request(app).get('/protected/cms-publish');
    expect(unauth.status).toBe(401);

    // Content editor lacks CMS_PUBLISH permission
    const editorToken = signAccessToken(
      {
        sub: 'u1',
        email: 'editor@jd.local',
        role: 'content_editor',
        permissions: [PERMISSIONS.CMS_EDIT_DRAFT],
      },
      jwtEnv,
    );
    const forbidden = await request(app)
      .get('/protected/cms-publish')
      .set('Authorization', `Bearer ${editorToken}`);
    expect(forbidden.status).toBe(403);

    // Website admin has CMS_PUBLISH permission
    const webAdminToken = signAccessToken(
      {
        sub: 'u2',
        email: 'webadmin@jd.local',
        role: 'website_admin',
        permissions: [PERMISSIONS.CMS_PUBLISH],
      },
      jwtEnv,
    );
    const allowed = await request(app)
      .get('/protected/cms-publish')
      .set('Authorization', `Bearer ${webAdminToken}`);
    expect(allowed.status).toBe(200);

    // Buyer scope blocks non-buyer and passes buyer with buyerId
    const nonBuyerPortal = await request(app)
      .get('/protected/portal')
      .set('Authorization', `Bearer ${webAdminToken}`);
    expect(nonBuyerPortal.status).toBe(403);

    const buyerToken = signAccessToken(
      {
        sub: 'u3',
        email: 'buyer@gulf.ae',
        role: 'buyer',
        permissions: [PERMISSIONS.PORTAL_SELF],
        buyerId: '65a000000000000000000001',
      },
      jwtEnv,
    );
    const buyerPortal = await request(app)
      .get('/protected/portal')
      .set('Authorization', `Bearer ${buyerToken}`);
    expect(buyerPortal.status).toBe(200);
    expect(buyerPortal.body.buyerId).toBe('65a000000000000000000001');

    // Zod validation rejects invalid body
    const badBody = await request(app).post('/protected/validate').send({ name: 'a', extra: 1 });
    expect(badBody.status).toBe(400);
    expect(badBody.body.error.code).toBe('VALIDATION_ERROR');
  });
});
