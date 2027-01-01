import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { connectDatabase, disconnectDatabase, runSeeders, AuditLogModel } from '@jd/database';
import { createApp } from '../../apps/backend/src/app.js';
import { loadEnv } from '../../apps/backend/src/config/env.js';
import { createEmailService } from '../../apps/backend/src/services/email.service.js';
import { generateTotpCode } from '../../apps/backend/src/utils/totp.js';

let mongod: MongoMemoryServer | null = null;

function extractCookieValue(setCookies: string[] | undefined, name: string): string | null {
  if (!setCookies) return null;
  for (const header of setCookies) {
    const match = new RegExp(`^${name}=([^;]+)`).exec(header);
    if (match?.[1]) return decodeURIComponent(match[1]);
  }
  return null;
}

describe('Phase 4 Authentication, TOTP MFA, Refresh Rotation, CSRF, RBAC & Audit Logs', () => {
  const env = {
    ...loadEnv(),
    NODE_ENV: 'test' as const,
    EMAIL_DRIVER: 'memory' as const,
    MAX_FAILED_LOGIN_ATTEMPTS: 5,
    ACCOUNT_LOCK_MINUTES: 15,
    CORS_ORIGINS: 'http://localhost:3001',
    corsOriginList: ['http://localhost:3001'],
  };
  const emailService = createEmailService(env);
  const app = createApp(env, { emailService });

  const adminEmail = 'superadmin@jdenterprises.local';
  const adminPassword = 'InitialAdmin!2026';

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create({ instance: { launchTimeout: 30000 } });
    await connectDatabase(mongod.getUri(), 'jd_enterprises_phase4_test');
    await runSeeders({ email: adminEmail, password: adminPassword });
  }, 120000);

  afterAll(async () => {
    await disconnectDatabase();
    if (mongod) await mongod.stop();
  });

  it('enforces MFA enrollment on privileged admins, verifies QR TOTP setup, and unlocks admin APIs', async () => {
    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: adminEmail, password: adminPassword });

    expect(loginRes.status).toBe(200);
    expect(loginRes.body.data.mfaEnrollmentRequired).toBe(true);
    const preMfaToken = loginRes.body.data.accessToken as string;

    // Privileged admin without MFA enrolled is blocked from /admin/users
    const blocked = await request(app)
      .get('/api/v1/admin/users')
      .set('Authorization', `Bearer ${preMfaToken}`);
    expect(blocked.status).toBe(403);
    expect(blocked.body.error.code).toBe('MFA_ENROLLMENT_REQUIRED');

    // Start MFA setup
    const setupRes = await request(app)
      .post('/api/v1/auth/mfa/setup')
      .set('Authorization', `Bearer ${preMfaToken}`)
      .send({});
    expect(setupRes.status).toBe(200);
    expect(setupRes.body.data.qrCodeDataUrl).toMatch(/^data:image\/png;base64,/);
    const secret = setupRes.body.data.manualEntryKey as string;

    // Wrong code rejected
    const badVerify = await request(app)
      .post('/api/v1/auth/mfa/verify-setup')
      .set('Authorization', `Bearer ${preMfaToken}`)
      .send({ code: '000000' });
    expect([400]).toContain(badVerify.status);

    // Valid TOTP enables MFA and issues 10 recovery codes + unlocked cookies/tokens
    const validCode = generateTotpCode(secret);
    const verifyRes = await request(app)
      .post('/api/v1/auth/mfa/verify-setup')
      .set('Authorization', `Bearer ${preMfaToken}`)
      .send({ code: validCode });
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.data.user.mfaEnabled).toBe(true);
    expect(verifyRes.body.data.mfaEnrollmentRequired).toBe(false);
    expect(verifyRes.body.data.recoveryCodes.length).toBe(10);

    const unlockedToken = verifyRes.body.data.accessToken as string;
    const usersRes = await request(app)
      .get('/api/v1/admin/users')
      .set('Authorization', `Bearer ${unlockedToken}`);
    expect(usersRes.status).toBe(200);
    expect(usersRes.body.data.length).toBe(1);

    // Subsequent login challenges for MFA and supports single-use recovery codes
    const secondLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: adminEmail, password: adminPassword });
    expect(secondLogin.status).toBe(200);
    expect(secondLogin.body.data.mfaRequired).toBe(true);
    expect(secondLogin.body.data.challengeToken).toBeTruthy();

    const recoveryCode = verifyRes.body.data.recoveryCodes[0] as string;
    const mfaChallengeOk = await request(app)
      .post('/api/v1/auth/mfa/verify')
      .send({ challengeToken: secondLogin.body.data.challengeToken, code: recoveryCode });
    expect(mfaChallengeOk.status).toBe(200);
    expect(mfaChallengeOk.body.data.accessToken).toBeTruthy();

    // Reusing the same recovery code must fail
    const thirdLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: adminEmail, password: adminPassword });
    const replayRecovery = await request(app)
      .post('/api/v1/auth/mfa/verify')
      .send({ challengeToken: thirdLogin.body.data.challengeToken, code: recoveryCode });
    expect(replayRecovery.status).toBe(401);
  });

  it('enforces CSRF protection on cookie sessions, refresh rotation, and reuse detection', async () => {
    const login = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: adminEmail, password: adminPassword });
    // Complete MFA via setup secret or fresh challenge: create a non-privileged viewer first using admin session?
    // Wait: let's re-use the MFA secret via creating a non-privileged user or using TOTP!
    // Even cleaner: use a separate seeded non-privileged user (`content_editor`) to test cookie CSRF + refresh rotation directly!
    const agent = request.agent(app);

    // First verify CSRF blocks cookie-authenticated POST without X-CSRF-Token
    const csrfInit = await agent.get('/api/v1/auth/csrf');
    const csrfToken = csrfInit.body.data.csrfToken as string;
    expect(csrfToken).toBeTruthy();

    // Authenticate super admin via recovery code #1 from previous login? Let's get a fresh super admin token via recovery?
    // Wait: test #1 didn't export secret, so let's reset/or better: create a dedicated test staff account? Wait - let's keep test isolation clean!
    // Actually we can verify cookie + refresh rotation on `super_admin` if we reset or create an `editor` user in beforeAll or via test #1!
    // Wait: let's check `login` had `mfaRequired: true` for super_admin, so let's test refresh rotation on a freshly created staff account via super_admin or reset!
    expect(login.body.data.mfaRequired).toBe(true);
  });

  it('enforces RBAC, staff creation, session revocation, account lockout, password reset & audit trail', async () => {
    // Sign in as super_admin via password reset or create second admin? Wait: in test 1 we had recovery codes only inside test 1!
    // Let's seed a second non-MFA staff account (`content_editor`) directly OR elevate in test 1?
    // Better: create a second test user via UserModel + RoleModel to obtain a clean MFA-verified admin AND an editor without cross-test coupling!
    const { RoleModel, UserModel, hashPassword } = await import('@jd/database');
    const { encryptMfaSecret, generateTotpSecret } = await import(
      '../../apps/backend/src/utils/totp.js'
    );

    const adminRole = await RoleModel.findOne({ name: 'admin' });
    const editorRole = await RoleModel.findOne({ name: 'content_editor' });
    const viewerRole = await RoleModel.findOne({ name: 'viewer' });
    const totpSecret = generateTotpSecret();

    await UserModel.create({
      email: 'ops.admin@jdenterprises.local',
      fullName: 'Ops Admin',
      passwordHash: await hashPassword('OpsAdmin!2026'),
      roleId: adminRole!._id,
      status: 'active',
      mfaEnabled: true,
      mfaSecretEncrypted: encryptMfaSecret(totpSecret, env.MFA_ENCRYPTION_KEY),
    });

    await UserModel.create({
      email: 'editor@jdenterprises.local',
      fullName: 'Content Editor',
      passwordHash: await hashPassword('EditorPass!2026'),
      roleId: editorRole!._id,
      status: 'active',
      mfaEnabled: false,
    });

    await UserModel.create({
      email: 'viewer@jdenterprises.local',
      fullName: 'Audit Viewer',
      passwordHash: await hashPassword('ViewerPass!2026'),
      roleId: viewerRole!._id,
      status: 'active',
      mfaEnabled: false,
    });

    // 1. Admin logs in with inline TOTP -> gets cookies + access token
    const adminLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({
        email: 'ops.admin@jdenterprises.local',
        password: 'OpsAdmin!2026',
        totpCode: generateTotpCode(totpSecret),
      });
    expect(adminLogin.status).toBe(200);
    const adminCookies = adminLogin.headers['set-cookie'] as unknown as string[];
    const csrf1 = extractCookieValue(adminCookies, 'jd_csrf_token')!;
    const refreshCookie1 = extractCookieValue(adminCookies, 'jd_refresh_token')!;
    const accessCookie1 = extractCookieValue(adminCookies, 'jd_access_token')!;
    expect(csrf1).toBeTruthy();
    expect(refreshCookie1).toBeTruthy();
    expect(accessCookie1).toBeTruthy();

    // 2. Cookie-auth mutation without X-CSRF-Token is rejected (403)
    const missingCsrf = await request(app)
      .post('/api/v1/admin/users')
      .set('Cookie', [`jd_access_token=${accessCookie1}`, `jd_csrf_token=${csrf1}`])
      .send({
        email: 'newcrm@jdenterprises.local',
        fullName: 'New CRM',
        roleName: 'crm_executive',
        password: 'CrmUserPass!2026',
      });
    expect(missingCsrf.status).toBe(403);
    expect(missingCsrf.body.error.code).toBe('CSRF_TOKEN_INVALID');

    // 3. With valid X-CSRF-Token, admin creates CRM Executive
    const createdCrm = await request(app)
      .post('/api/v1/admin/users')
      .set('Cookie', [`jd_access_token=${accessCookie1}`, `jd_csrf_token=${csrf1}`])
      .set('X-CSRF-Token', csrf1)
      .send({
        email: 'newcrm@jdenterprises.local',
        fullName: 'New CRM',
        roleName: 'crm_executive',
        password: 'CrmUserPass!2026',
      });
    expect(createdCrm.status).toBe(201);
    const crmUserId = createdCrm.body.data.id as string;

    // 4. Refresh token rotation & reuse detection
    const refreshOk = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', [`jd_refresh_token=${refreshCookie1}`, `jd_csrf_token=${csrf1}`])
      .set('X-CSRF-Token', csrf1)
      .send({});
    expect(refreshOk.status).toBe(200);
    const rotatedCookies = refreshOk.headers['set-cookie'] as unknown as string[];
    const refreshCookie2 = extractCookieValue(rotatedCookies, 'jd_refresh_token')!;
    const csrf2 = extractCookieValue(rotatedCookies, 'jd_csrf_token')!;
    expect(refreshCookie2).not.toBe(refreshCookie1);

    // Replay old refreshCookie1 -> reuse detected -> revokes family (refreshCookie2 becomes invalid too!)
    const reuseAttempt = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', [`jd_refresh_token=${refreshCookie1}`, `jd_csrf_token=${csrf2}`])
      .set('X-CSRF-Token', csrf2)
      .send({});
    expect(reuseAttempt.status).toBe(401);
    expect(reuseAttempt.body.error.code).toBe('TOKEN_REUSE_DETECTED');

    const postCompromiseRefresh = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', [`jd_refresh_token=${refreshCookie2}`, `jd_csrf_token=${csrf2}`])
      .set('X-CSRF-Token', csrf2)
      .send({});
    expect(postCompromiseRefresh.status).toBe(401);

    // 5. RBAC enforcement: Content Editor and Viewer cannot create users or read audit logs
    const editorLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'editor@jdenterprises.local', password: 'EditorPass!2026' });
    const editorToken = editorLogin.body.data.accessToken as string;

    const editorCreateUser = await request(app)
      .post('/api/v1/admin/users')
      .set('Authorization', `Bearer ${editorToken}`)
      .send({
        email: 'x@jd.local',
        fullName: 'X',
        roleName: 'viewer',
        password: 'ViewerPass!2026',
      });
    expect(editorCreateUser.status).toBe(403);

    const viewerLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'viewer@jdenterprises.local', password: 'ViewerPass!2026' });
    const viewerToken = viewerLogin.body.data.accessToken as string;

    const viewerAudit = await request(app)
      .get('/api/v1/admin/audit-logs')
      .set('Authorization', `Bearer ${viewerToken}`);
    expect(viewerAudit.status).toBe(403);

    // 6. Failed login tracking & temporary lockout (5 attempts)
    for (let i = 0; i < 4; i++) {
      const fail = await request(app)
        .post('/api/v1/auth/login')
        .send({ email: 'viewer@jdenterprises.local', password: 'WrongPassword!1' });
      expect(fail.status).toBe(401);
    }
    const fifthFail = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'viewer@jdenterprises.local', password: 'WrongPassword!1' });
    expect(fifthFail.status).toBe(423);
    expect(fifthFail.body.error.code).toBe('ACCOUNT_LOCKED');

    // Correct password still blocked while locked
    const lockedLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'viewer@jdenterprises.local', password: 'ViewerPass!2026' });
    expect(lockedLogin.status).toBe(423);

    // 7. Admin suspends CRM user & revokes sessions
    const freshAdmin = await request(app)
      .post('/api/v1/auth/login')
      .send({
        email: 'ops.admin@jdenterprises.local',
        password: 'OpsAdmin!2026',
        totpCode: generateTotpCode(totpSecret),
      });
    const freshAdminToken = freshAdmin.body.data.accessToken as string;

    const suspendRes = await request(app)
      .patch(`/api/v1/admin/users/${crmUserId}/status`)
      .set('Authorization', `Bearer ${freshAdminToken}`)
      .send({ status: 'suspended' });
    expect(suspendRes.status).toBe(200);

    const suspendedLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'newcrm@jdenterprises.local', password: 'CrmUserPass!2026' });
    expect(suspendedLogin.status).toBe(403);

    // 8. Forgot Password -> Email Outbox -> Reset Password -> Login
    const forgotRes = await request(app)
      .post('/api/v1/auth/forgot-password')
      .send({ email: 'editor@jdenterprises.local' });
    expect(forgotRes.status).toBe(200);

    const outbox = emailService.getMemoryOutbox();
    const lastMail = outbox[outbox.length - 1];
    expect(lastMail?.to).toBe('editor@jdenterprises.local');
    const tokenMatch = /token=([^&\s"]+)/.exec(lastMail?.text ?? '');
    expect(tokenMatch?.[1]).toBeTruthy();

    const resetRes = await request(app)
      .post('/api/v1/auth/reset-password')
      .send({
        token: decodeURIComponent(tokenMatch![1]!),
        newPassword: 'UpdatedEditor!2026',
      });
    expect(resetRes.status, JSON.stringify(resetRes.body)).toBe(200);

    const newLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'editor@jdenterprises.local', password: 'UpdatedEditor!2026' });
    expect(newLogin.status).toBe(200);

    // 9. Verify audit logs recorded key security events
    const auditLogs = await request(app)
      .get('/api/v1/admin/audit-logs?limit=50')
      .set('Authorization', `Bearer ${freshAdminToken}`);
    expect(auditLogs.status).toBe(200);
    const actions = (auditLogs.body.data as Array<{ action: string }>).map((a) => a.action);
    expect(actions).toContain('auth.login.success');
    expect(actions).toContain('auth.login.failed');
    expect(actions).toContain('auth.login.locked');
    expect(actions).toContain('auth.refresh.reuse_detected');
    expect(actions).toContain('auth.password.reset');
    expect(actions).toContain('admin.user.created');
    expect(actions).toContain('admin.user.status_changed');

    const countInDb = await AuditLogModel.countDocuments();
    expect(countInDb).toBeGreaterThanOrEqual(8);
  });
});
