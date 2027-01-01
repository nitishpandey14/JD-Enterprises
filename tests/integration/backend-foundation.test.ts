import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import mongoose from 'mongoose';
import { CategoryModel, connectDatabase, disconnectDatabase } from '@jd/database';
import { createApp } from '../../apps/backend/src/app.js';
import { loadEnv } from '../../apps/backend/src/config/env.js';

let mongod: MongoMemoryServer | null = null;

describe('Backend Phase 3 DB-Connected API & Error Handling', () => {
  beforeAll(async () => {
    mongod = await MongoMemoryServer.create({ instance: { launchTimeout: 30000 } });
    await connectDatabase(mongod.getUri(), 'jd_enterprises_api_test');
  }, 120000);

  afterAll(async () => {
    await disconnectDatabase();
    if (mongod) {
      await mongod.stop();
    }
  });

  it('reports live database connectivity on /api/v1/health and /api/v1/ready without leaking URI', async () => {
    const env = {
      ...loadEnv(),
      NODE_ENV: 'test' as const,
      MONGODB_URI: 'mongodb+srv://secretUser:secretPass@cluster0.example.mongodb.net/jd',
      databaseMode: 'atlas' as const,
    };
    const app = createApp(env);

    const health = await request(app).get('/api/v1/health');
    expect(health.status).toBe(200);
    expect(health.body.success).toBe(true);
    expect(health.body.data.database.status).toBe('connected');
    expect(health.body.meta.databaseMode).toBe('atlas');
    expect(JSON.stringify(health.body)).not.toContain('secretPass');
    expect(JSON.stringify(health.body)).not.toContain('secretUser');

    const ready = await request(app).get('/api/v1/ready');
    expect(ready.status).toBe(200);
    expect(ready.body.data.ready).toBe(true);

    const docs = await request(app).get('/api/v1/docs');
    expect(docs.status).toBe(200);
    expect(docs.body.data.collectionsRegistered.length).toBe(27);
  });

  it('maps Mongoose duplicate key and validation errors cleanly in centralized errorHandler', async () => {
    const env = { ...loadEnv(), NODE_ENV: 'test' as const, MONGODB_URI: undefined };
    const app = createApp(env);

    // Mount temporary test routes onto app before error middleware via direct supertest on errorHandler
    const express = (await import('express')).default;
    const { errorHandler } = await import('../../apps/backend/src/middleware/errorHandler.js');
    const testApp = express();
    testApp.get('/dup', async (_req, _res, next) => {
      try {
        await CategoryModel.create({ name: 'Rice', slug: 'dup-rice', isActive: true, sortOrder: 1 });
        await CategoryModel.create({ name: 'Rice 2', slug: 'dup-rice', isActive: true, sortOrder: 2 });
      } catch (e) {
        next(e);
      }
    });
    testApp.get('/cast', (_req, _res, next) => {
      next(new mongoose.Error.CastError('ObjectId', 'bad-id', '_id'));
    });
    testApp.use(errorHandler);

    const dupRes = await request(testApp).get('/dup');
    expect(dupRes.status).toBe(409);
    expect(dupRes.body.error.code).toBe('DUPLICATE_KEY');

    const castRes = await request(testApp).get('/cast');
    expect(castRes.status).toBe(400);
    expect(castRes.body.error.code).toBe('INVALID_IDENTIFIER');

    // Verify original app still returns clean 404
    const notFound = await request(app).get('/api/v1/unknown');
    expect(notFound.status).toBe(404);
  });
});
