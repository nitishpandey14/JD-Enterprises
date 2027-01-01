import { AuditLogModel } from '../schemas/audit-log.schema.js';
import { RoleModel } from '../schemas/role.schema.js';
import { UserModel } from '../schemas/user.schema.js';
import { hashPassword } from '../src/password.js';
import { seedRoles } from './roles.seeder.js';

export interface AdminSeedOptions {
  email?: string;
  password?: string;
  fullName?: string;
}

export interface AdminSeedResult {
  email: string;
  created: boolean;
  alreadyExists?: boolean;
}

export interface SuperAdminResetOptions {
  email?: string;
  newPassword?: string;
}

const WEAK_PLACEHOLDER_PATTERNS = [
  'changeme',
  'replace-with',
  'example-password',
  'admin123456',
  'superadmin123',
  'password123',
  'defaultpassword',
] as const;

export function validateBootstrapPassword(password: string): void {
  if (password.length < 12 || password.length > 128) {
    throw new Error(
      'Super Admin bootstrap password must be between 12 and 128 characters long.',
    );
  }
  if (!/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/\d/.test(password) || !/[^A-Za-z0-9]/.test(password)) {
    throw new Error(
      'Super Admin password must include at least one uppercase letter, lowercase letter, digit, and special character.',
    );
  }
  const normalized = password.toLowerCase();
  if (
    normalized === 'password' ||
    WEAK_PLACEHOLDER_PATTERNS.some((pattern) => normalized.includes(pattern))
  ) {
    throw new Error(
      'Super Admin password must not contain default, example, or placeholder phrases.',
    );
  }
}

export function resolveBootstrapEnvCredentials(options: AdminSeedOptions = {}): {
  email: string;
  password: string;
  fullName: string;
} {
  const email = (
    options.email ??
    process.env.INITIAL_SUPER_ADMIN_EMAIL ??
    process.env.SEED_ADMIN_EMAIL ??
    ''
  )
    .trim()
    .toLowerCase();

  const password =
    options.password ??
    process.env.INITIAL_SUPER_ADMIN_PASSWORD ??
    process.env.SEED_ADMIN_PASSWORD ??
    '';

  const fullName =
    (
      options.fullName ??
      process.env.INITIAL_SUPER_ADMIN_NAME ??
      'JD Enterprises Super Admin'
    ).trim() || 'JD Enterprises Super Admin';

  return { email, password, fullName };
}

/**
 * Performs a strict one-time creation of the initial Super Admin account using
 * environment variables (or explicit programmatic options in controlled tests).
 * Never falls back to a hardcoded default password and refuses to overwrite or
 * duplicate an existing Super Admin account.
 */
export async function seedInitialAdmin(options: AdminSeedOptions = {}): Promise<AdminSeedResult> {
  const superAdminRole = await RoleModel.findOne({ name: 'super_admin' });
  if (!superAdminRole) {
    throw new Error('super_admin role must be seeded before creating the initial admin user.');
  }

  const existingSuperAdmin = await UserModel.findOne({ roleId: superAdminRole._id }).select('email');
  if (existingSuperAdmin) {
    return {
      email: existingSuperAdmin.email,
      created: false,
      alreadyExists: true,
    };
  }

  const { email, password, fullName } = resolveBootstrapEnvCredentials(options);
  if (!email || !password) {
    throw new Error(
      'INITIAL_SUPER_ADMIN_EMAIL and INITIAL_SUPER_ADMIN_PASSWORD (or SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD) must be provided to bootstrap the initial Super Admin account.',
    );
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('Invalid email address provided for initial Super Admin bootstrap.');
  }

  validateBootstrapPassword(password);

  const existingSameEmail = await UserModel.findOne({ email }).select('_id');
  if (existingSameEmail) {
    throw new Error(
      'Cannot bootstrap initial Super Admin: an account with that email already exists under another role.',
    );
  }

  const passwordHash = await hashPassword(password);

  try {
    const created = await UserModel.create({
      email,
      fullName,
      passwordHash,
      roleId: superAdminRole._id,
      status: 'active',
      mfaEnabled: false,
      passwordChangedAt: new Date(),
      failedLoginAttempts: 0,
      refreshTokens: [],
    });

    await AuditLogModel.create({
      actorUserId: created._id,
      actorEmail: created.email,
      actorRole: 'super_admin',
      action: 'auth.bootstrap.super_admin_created',
      resourceType: 'user',
      resourceId: String(created._id),
      changes: { method: 'env_bootstrap' },
      status: 'success',
    });

    return { email: created.email, created: true, alreadyExists: false };
  } catch (error) {
    const mongoCode = (error as { code?: number } | null)?.code;
    if (mongoCode === 11000) {
      const concurrentAdmin = await UserModel.findOne({ roleId: superAdminRole._id }).select('email');
      if (concurrentAdmin) {
        return { email: concurrentAdmin.email, created: false, alreadyExists: true };
      }
    }
    throw error;
  }
}

export async function bootstrapSuperAdmin(options: AdminSeedOptions = {}): Promise<AdminSeedResult> {
  await seedRoles();
  return seedInitialAdmin(options);
}

/**
 * Out-of-band CLI helper to reset an existing Super Admin password using environment variables,
 * revoking all active refresh-token sessions and resetting lockouts cleanly.
 */
export async function resetSuperAdminPassword(
  options: SuperAdminResetOptions = {},
): Promise<{ email: string; sessionsRevoked: number }> {
  const email = (
    options.email ??
    process.env.ADMIN_RESET_EMAIL ??
    process.env.INITIAL_SUPER_ADMIN_EMAIL ??
    ''
  )
    .trim()
    .toLowerCase();

  const newPassword = options.newPassword ?? process.env.ADMIN_NEW_PASSWORD ?? '';

  if (!email || !newPassword) {
    throw new Error(
      'ADMIN_RESET_EMAIL (or INITIAL_SUPER_ADMIN_EMAIL) and ADMIN_NEW_PASSWORD environment variables are required.',
    );
  }

  validateBootstrapPassword(newPassword);

  const superAdminRole = await RoleModel.findOne({ name: 'super_admin' });
  if (!superAdminRole) {
    throw new Error('super_admin role does not exist in MongoDB.');
  }

  const user = await UserModel.findOne({ email }).select(
    '+refreshTokens +passwordResetTokenHash',
  );
  if (!user) {
    throw new Error(`No account found with email "${email}".`);
  }
  if (String(user.roleId) !== String(superAdminRole._id)) {
    throw new Error('Target user does not hold the super_admin role.');
  }

  const now = new Date();
  let sessionsRevoked = 0;
  for (const session of user.refreshTokens) {
    if (!session.revokedAt) {
      session.revokedAt = now;
      sessionsRevoked += 1;
    }
  }

  user.passwordHash = await hashPassword(newPassword);
  user.passwordChangedAt = now;
  user.passwordResetTokenHash = null;
  user.passwordResetExpiresAt = null;
  user.failedLoginAttempts = 0;
  user.lockedUntil = null;
  if (user.status !== 'active') {
    user.status = 'active';
  }
  await user.save();

  await AuditLogModel.create({
    actorUserId: user._id,
    actorEmail: user.email,
    actorRole: 'super_admin',
    action: 'auth.password.cli_reset',
    resourceType: 'user',
    resourceId: String(user._id),
    changes: { sessionsRevoked },
    status: 'success',
  });

  return { email: user.email, sessionsRevoked };
}
