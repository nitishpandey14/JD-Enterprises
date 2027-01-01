import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../apps/backend/src/app.js';
import { loadEnv } from '../../apps/backend/src/config/env.js';

describe('Backend Phase 1 Foundation Integration', () => {
  const env = {
    ...loadEnv(),
    NODE_ENV: 'test' as const,
    MONGODB_URI: undefined,
  };
  const app = createApp(env);

  it('returns standardized health payload and security headers', async () => {
    const res = await request(app).get('/api/v1/health');

    expect(res.status).toBe(200);
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.body.success).toBe(true);
    expect(res.body.data.service).toBe('jd-enterprises-backend');
    expect(res.body.data.status).toBe('ok');
    expect(res.body.data.database.status).toBe('not_configured');
  });

  it('returns readiness status 200 when DB is optional in Phase 1', async () => {
    const res = await request(app).get('/api/v1/ready');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.ready).toBe(true);
  });

  it('returns standardized 404 envelope for unknown API routes', async () => {
    const res = await request(app).get('/api/v1/non-existent-route');
    expect(res.status).toBe(404);
    expect(res.body).toMatchObject({
      success: false,
      error: {
        code: 'NOT_FOUND',
      },
    });
  });
});
