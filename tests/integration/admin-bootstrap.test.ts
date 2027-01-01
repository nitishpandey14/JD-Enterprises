import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import {
  AuditLogModel,
  RoleModel,
  UserModel,
  bootstrapSuperAdmin,
  connectDatabase,
  disconnectDatabase,
  resetSuperAdminPassword,
  seedRoles,
  verifyPassword,
} from '@jd/database';
import { createApp } from '../../apps/backend/src/app.js';
import { loadEnv } from '../../apps/backend/src/config/env.js';
import { createEmailService } from '../../apps/backend/src/services/email.service.js';
import { runStartupAdminBootstrap } from '../../apps/backend/src/services/bootstrap.service.js';
import { generateTotpCode } from '../../apps/backend/src/utils/totp.js';

describe('One-Time Super Admin Environment Bootstrap & Secure Password Reset', () => {
  let mongod: MongoMemoryServer | null = null;

  const env = {
    ...loadEnv(),
    NODE_ENV: 'test' as const,
    EMAIL_DRIVER: 'memory' as const,
  };
  const emailService = createEmailService(env);
  const app = createApp(env, { emailService });

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create({ instance: { launchTimeout: 30000 } });
    await connectDatabase(mongod.getUri(), 'jd_enterprises_bootstrap_test');
    await seedRoles();
  }, 120000);

  afterAll(async () => {
    await disconnectDatabase();
    if (mongod) {
      await mongod.stop();
    }
  });

  beforeEach(async () => {
    await UserModel.deleteMany({});
    await AuditLogModel.deleteMany({});
    delete process.env.INITIAL_SUPER_ADMIN_EMAIL;
    delete process.env.INITIAL_SUPER_ADMIN_PASSWORD;
    delete process.env.INITIAL_SUPER_ADMIN_NAME;
    delete process.env.SEED_ADMIN_EMAIL;
    delete process.env.SEED_ADMIN_PASSWORD;
    delete process.env.ADMIN_RESET_EMAIL;
    delete process.env.ADMIN_NEW_PASSWORD;
  });

  it('refuses bootstrap when no env credentials exist and rejects weak/placeholder passwords', async () => {
    const logs: unknown[] = [];
    const logger = {
      info: (obj: unknown, msg?: string) => logs.push({ level: 'info', obj, msg }),
      warn: (obj: unknown, msg?: string) => logs.push({ level: 'warn', obj, msg }),
      error: (obj: unknown, msg?: string) => logs.push({ level: 'error', obj, msg }),
    };

    const startupAwaiting = await runStartupAdminBootstrap(
      {
        INITIAL_SUPER_ADMIN_EMAIL: undefined,
        INITIAL_SUPER_ADMIN_PASSWORD: undefined,
        INITIAL_SUPER_ADMIN_NAME: undefined,
        SEED_ADMIN_EMAIL: undefined,
        SEED_ADMIN_PASSWORD: undefined,
      },
      logger,
    );
    expect(startupAwaiting.status).toBe('awaiting_env');
    expect(startupAwaiting.created).toBe(false);
    expect(await UserModel.countDocuments()).toBe(0);

    await expect(bootstrapSuperAdmin()).rejects.toThrow(
      /INITIAL_SUPER_ADMIN_EMAIL and INITIAL_SUPER_ADMIN_PASSWORD/,
    );

    await expect(
      bootstrapSuperAdmin({
        email: 'root@jdenterprises.com',
        password: 'ChangeMeBeforeStaging!2026',
      }),
    ).rejects.toThrow(/placeholder/i);

    await expect(
      bootstrapSuperAdmin({
        email: 'root@jdenterprises.com',
        password: 'Short!1A',
      }),
    ).rejects.toThrow(/between 12 and 128 characters/);

    await expect(
      runStartupAdminBootstrap(
        {
          INITIAL_SUPER_ADMIN_EMAIL: 'root@jdenterprises.com',
          INITIAL_SUPER_ADMIN_PASSWORD: undefined,
          INITIAL_SUPER_ADMIN_NAME: undefined,
          SEED_ADMIN_EMAIL: undefined,
          SEED_ADMIN_PASSWORD: undefined,
        },
        logger,
      ),
    ).rejects.toThrow(/Incomplete Super Admin bootstrap configuration/);
  });

  it('creates one-time Super Admin from env vars, audits it without leaking secrets, and blocks duplicate creation', async () => {
    process.env.INITIAL_SUPER_ADMIN_EMAIL = 'founder@jdenterprises.example';
    process.env.INITIAL_SUPER_ADMIN_PASSWORD = 'V3ryStr0ng!ExportKey#91';
    process.env.INITIAL_SUPER_ADMIN_NAME = 'JD Founder';

    const logs: unknown[] = [];
    const logger = {
      info: (obj: unknown, msg?: string) => logs.push({ level: 'info', obj, msg }),
      warn: (obj: unknown, msg?: string) => logs.push({ level: 'warn', obj, msg }),
      error: (obj: unknown, msg?: string) => logs.push({ level: 'error', obj, msg }),
    };

    const first = await runStartupAdminBootstrap(
      {
        INITIAL_SUPER_ADMIN_EMAIL: process.env.INITIAL_SUPER_ADMIN_EMAIL,
        INITIAL_SUPER_ADMIN_PASSWORD: process.env.INITIAL_SUPER_ADMIN_PASSWORD,
        INITIAL_SUPER_ADMIN_NAME: process.env.INITIAL_SUPER_ADMIN_NAME,
        SEED_ADMIN_EMAIL: undefined,
        SEED_ADMIN_PASSWORD: undefined,
      },
      logger,
    );
    expect(first).toEqual({
      status: 'created',
      email: 'founder@jdenterprises.example',
      created: true,
    });
    expect(JSON.stringify(logs)).not.toContain('V3ryStr0ng!ExportKey#91');

    const audit = await AuditLogModel.findOne({ action: 'auth.bootstrap.super_admin_created' });
    expect(audit).not.toBeNull();
    expect(audit?.actorEmail).toBe('founder@jdenterprises.example');
    expect(JSON.stringify(audit)).not.toContain('V3ryStr0ng!ExportKey#91');

    // Second invocation even with different email/password MUST skip (strictly one-time)
    const second = await bootstrapSuperAdmin({
      email: 'attacker@jdenterprises.example',
      password: 'An0therStr0ng!Password#2',
    });
    expect(second).toEqual({
      email: 'founder@jdenterprises.example',
      created: false,
      alreadyExists: true,
    });

    const superRole = await RoleModel.findOne({ name: 'super_admin' });
    expect(await UserModel.countDocuments({ roleId: superRole!._id })).toBe(1);

    // Login verifies bcrypt password & requires mandatory MFA setup before full access
    const loginRes = await request(app).post('/api/v1/auth/login').send({
      email: 'founder@jdenterprises.example',
      password: 'V3ryStr0ng!ExportKey#91',
    });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.data.mfaEnrollmentRequired).toBe(true);
    expect(loginRes.body.data.user.role).toBe('super_admin');
  });

  it('prevents elevating an existing non-super-admin email during bootstrap and supports secure CLI password reset', async () => {
    const viewerRole = await RoleModel.findOne({ name: 'viewer' });
    expect(viewerRole).not.toBeNull();

    await UserModel.create({
      email: 'staff@jdenterprises.example',
      fullName: 'Viewer Account',
      passwordHash: '$2a$12$existinghashshouldneverbeoverwrittenxxxxxxxxxxxxxxxxxx',
      roleId: viewerRole!._id,
      status: 'active',
      mfaEnabled: false,
      failedLoginAttempts: 0,
      refreshTokens: [],
    });

    await expect(
      bootstrapSuperAdmin({
        email: 'staff@jdenterprises.example',
        password: 'V3ryStr0ng!ExportKey#91',
      }),
    ).rejects.toThrow(/already exists under another role/);

    // Reset password cannot target non-super_admin
    await expect(
      resetSuperAdminPassword({
        email: 'staff@jdenterprises.example',
        newPassword: 'R0tatedStr0ng!ExportKey#92',
      }),
    ).rejects.toThrow(/does not hold the super_admin role/);

    // Bootstrap actual Super Admin, lock them out after failed logins, then reset via CLI helper
    await bootstrapSuperAdmin({
      email: 'super@jdenterprises.example',
      password: 'V3ryStr0ng!ExportKey#91',
    });

    const loginRes = await request(app).post('/api/v1/auth/login').send({
      email: 'super@jdenterprises.example',
      password: 'V3ryStr0ng!ExportKey#91',
    });
    expect(loginRes.status).toBe(200);
    const setupRes = await request(app)
      .post('/api/v1/auth/mfa/setup')
      .set('Authorization', `Bearer ${loginRes.body.data.accessToken as string}`)
      .send({});
    expect(setupRes.status).toBe(200);
    const secret = setupRes.body.data.manualEntryKey as string;
    const mfaEnableRes = await request(app)
      .post('/api/v1/auth/mfa/verify-setup')
      .set('Authorization', `Bearer ${loginRes.body.data.accessToken as string}`)
      .send({ code: generateTotpCode(secret) });
    expect(mfaEnableRes.status).toBe(200);

    const preResetRefreshToken = mfaEnableRes.body.data.refreshToken as string;
    expect(preResetRefreshToken).toBeTruthy();

    await UserModel.updateOne(
      { email: 'super@jdenterprises.example' },
      { failedLoginAttempts: 5, lockedUntil: new Date(Date.now() + 600_000) },
    );

    const resetResult = await resetSuperAdminPassword({
      email: 'super@jdenterprises.example',
      newPassword: 'R0tatedStr0ng!ExportKey#92',
    });
    expect(resetResult.email).toBe('super@jdenterprises.example');
    expect(resetResult.sessionsRevoked).toBeGreaterThanOrEqual(1);

    // Pre-reset refresh token MUST be rejected after reset
    const staleRefreshRes = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: preResetRefreshToken });
    expect(staleRefreshRes.status).toBe(401);

    const updated = await UserModel.findOne({ email: 'super@jdenterprises.example' }).select(
      '+passwordHash',
    );
    expect(updated?.failedLoginAttempts).toBe(0);
    expect(updated?.lockedUntil).toBeNull();
    expect(await verifyPassword('V3ryStr0ng!ExportKey#91', updated!.passwordHash)).toBe(false);
    expect(await verifyPassword('R0tatedStr0ng!ExportKey#92', updated!.passwordHash)).toBe(true);

    const oldLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'super@jdenterprises.example',
      password: 'V3ryStr0ng!ExportKey#91',
    });
    expect(oldLogin.status).toBe(401);

    const newLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'super@jdenterprises.example',
      password: 'R0tatedStr0ng!ExportKey#92',
    });
    expect(newLogin.status).toBe(200);
    expect(newLogin.body.data.mfaRequired).toBe(true);

    const mfaLoginRes = await request(app).post('/api/v1/auth/mfa/verify').send({
      challengeToken: newLogin.body.data.challengeToken as string,
      code: generateTotpCode(secret),
    });
    expect(mfaLoginRes.status).toBe(200);

    const adminUsersRes = await request(app)
      .get('/api/v1/admin/users')
      .set('Authorization', `Bearer ${mfaLoginRes.body.data.accessToken as string}`);
    expect(adminUsersRes.status).toBe(200);

    const resetAudit = await AuditLogModel.findOne({ action: 'auth.password.cli_reset' });
    expect(resetAudit).not.toBeNull();
  });
});
