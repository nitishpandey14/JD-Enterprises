import { bootstrapSuperAdmin, RoleModel, UserModel } from '@jd/database';
import type { AppEnv } from '../config/env.js';

export interface BootstrapLogger {
  info: (obj: unknown, msg?: string) => void;
  warn: (obj: unknown, msg?: string) => void;
  error: (obj: unknown, msg?: string) => void;
}

export interface StartupBootstrapResult {
  status: 'already_exists' | 'created' | 'awaiting_env';
  email: string | null;
  created: boolean;
}

/**
 * Checks whether MongoDB already has a Super Admin user. If none exists, performs a strict
 * one-time environment-driven Super Admin bootstrap without ever falling back to a default password.
 */
export async function runStartupAdminBootstrap(
  env: Pick<
    AppEnv,
    | 'INITIAL_SUPER_ADMIN_EMAIL'
    | 'INITIAL_SUPER_ADMIN_PASSWORD'
    | 'INITIAL_SUPER_ADMIN_NAME'
    | 'SEED_ADMIN_EMAIL'
    | 'SEED_ADMIN_PASSWORD'
  >,
  logger?: BootstrapLogger,
): Promise<StartupBootstrapResult> {
  const email = env.INITIAL_SUPER_ADMIN_EMAIL ?? env.SEED_ADMIN_EMAIL;
  const password = env.INITIAL_SUPER_ADMIN_PASSWORD ?? env.SEED_ADMIN_PASSWORD;
  const fullName = env.INITIAL_SUPER_ADMIN_NAME ?? 'JD Enterprises Super Admin';

  const superAdminRole = await RoleModel.findOne({ name: 'super_admin' }).select('_id');
  const existingSuperAdmin = superAdminRole
    ? await UserModel.findOne({ roleId: superAdminRole._id }).select('email')
    : null;

  if (existingSuperAdmin) {
    if (password) {
      logger?.warn(
        { email: existingSuperAdmin.email },
        'Super Admin account already exists; bootstrap skipped. Remove INITIAL_SUPER_ADMIN_PASSWORD / SEED_ADMIN_PASSWORD from runtime environment variables.',
      );
    }
    return {
      status: 'already_exists',
      email: existingSuperAdmin.email,
      created: false,
    };
  }

  if (!email && !password) {
    logger?.warn(
      {},
      'No Super Admin account exists in MongoDB. Set INITIAL_SUPER_ADMIN_EMAIL and INITIAL_SUPER_ADMIN_PASSWORD (or run npm run admin:bootstrap) to initialize the first Super Admin.',
    );
    return {
      status: 'awaiting_env',
      email: null,
      created: false,
    };
  }

  if (!email || !password) {
    throw new Error(
      'Incomplete Super Admin bootstrap configuration: both INITIAL_SUPER_ADMIN_EMAIL and INITIAL_SUPER_ADMIN_PASSWORD must be provided.',
    );
  }

  const result = await bootstrapSuperAdmin({
    email,
    password,
    fullName,
  });

  if (result.created) {
    logger?.info(
      { email: result.email },
      'One-time Super Admin created via environment bootstrap. Unset INITIAL_SUPER_ADMIN_PASSWORD from env and enroll TOTP MFA on first Admin sign-in.',
    );
    return {
      status: 'created',
      email: result.email,
      created: true,
    };
  }

  return {
    status: 'already_exists',
    email: result.email,
    created: false,
  };
}
