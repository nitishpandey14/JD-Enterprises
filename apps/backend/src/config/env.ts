import { z } from 'zod';
import { loadWorkspaceEnv, validateMongoUri } from '@jd/database';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'silent']).default('info'),
  BACKEND_PORT: z.coerce.number().int().positive().default(4000),
  CORS_ORIGINS: z
    .string()
    .default('http://localhost:3000,http://localhost:3001,http://localhost:3002'),
  MONGODB_URI: z.string().optional(),
  MONGODB_DB_NAME: z.string().default('jd_enterprises'),
  TRUST_PROXY: z.coerce.number().int().min(0).default(1),
  JWT_ACCESS_SECRET: z.string().min(16).default('dev-access-secret-replace-before-prod'),
  JWT_REFRESH_SECRET: z.string().min(16).default('dev-refresh-secret-replace-before-prod'),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),
  MFA_ENCRYPTION_KEY: z
    .string()
    .min(32)
    .default('0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef'),
  COOKIE_DOMAIN: z.string().optional(),
  COOKIE_SECURE: z
    .string()
    .optional()
    .transform((v) => v === 'true'),
  MAX_FAILED_LOGIN_ATTEMPTS: z.coerce.number().int().min(3).max(20).default(5),
  ACCOUNT_LOCK_MINUTES: z.coerce.number().int().min(1).max(1440).default(15),
  EMAIL_DRIVER: z.enum(['console', 'resend', 'memory']).default('console'),
  RESEND_API_KEY: z.string().optional(),
  EMAIL_FROM: z.string().default('JD Enterprises <noreply@jdenterprises.local>'),
  ADMIN_NOTIFICATION_EMAIL: z.string().email().default('jdenterprisesatbpl@gmail.com'),
  NEXT_PUBLIC_FRONTEND_URL: z.string().default('http://localhost:3000'),
  NEXT_PUBLIC_ADMIN_URL: z.string().default('http://localhost:3001'),
  NEXT_PUBLIC_PORTAL_URL: z.string().default('http://localhost:3002'),
  STORAGE_DRIVER: z.enum(['local', 'r2']).default('local'),
  LOCAL_STORAGE_PATH: z.string().default('./uploads'),
  R2_ACCOUNT_ID: z.string().optional(),
  R2_ACCESS_KEY_ID: z.string().optional(),
  R2_SECRET_ACCESS_KEY: z.string().optional(),
  R2_PUBLIC_BUCKET: z.string().optional(),
  R2_PRIVATE_BUCKET: z.string().optional(),
  R2_PUBLIC_BASE_URL: z.string().optional(),
  REVALIDATE_SECRET: z.string().min(16).default('dev-revalidate-secret-replace-prod'),
  CMS_PREVIEW_SECRET: z.string().min(16).default('dev-cms-preview-secret-replace-prod'),
  INITIAL_SUPER_ADMIN_EMAIL: z
    .string()
    .optional()
    .transform((v) => v?.trim().toLowerCase() || undefined),
  INITIAL_SUPER_ADMIN_PASSWORD: z
    .string()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined)),
  INITIAL_SUPER_ADMIN_NAME: z
    .string()
    .optional()
    .transform((v) => v?.trim() || undefined),
  SEED_ADMIN_EMAIL: z
    .string()
    .optional()
    .transform((v) => v?.trim().toLowerCase() || undefined),
  SEED_ADMIN_PASSWORD: z
    .string()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined)),
});

export type AppEnv = z.infer<typeof envSchema> & {
  corsOriginList: string[];
  databaseMode: 'atlas' | 'local' | 'unconfigured';
  cookieSecureEffective: boolean;
};

export function loadEnv(): AppEnv {
  loadWorkspaceEnv();
  const parsed = envSchema.parse(process.env);
  const trimmedUri = parsed.MONGODB_URI?.trim() || undefined;

  let databaseMode: AppEnv['databaseMode'] = 'unconfigured';
  if (trimmedUri) {
    const check = validateMongoUri(trimmedUri);
    if (!check.valid) {
      throw new Error(check.reason ?? 'Invalid MONGODB_URI');
    }
    databaseMode = check.isAtlas ? 'atlas' : 'local';
  }

  if (parsed.NODE_ENV === 'production') {
    if (
      parsed.JWT_ACCESS_SECRET.includes('dev-') ||
      parsed.JWT_REFRESH_SECRET.includes('dev-') ||
      parsed.JWT_ACCESS_SECRET.length < 32 ||
      parsed.JWT_REFRESH_SECRET.length < 32
    ) {
      throw new Error('Production environment requires strong JWT secrets (>= 32 chars).');
    }
    if (parsed.MFA_ENCRYPTION_KEY.startsWith('0123456789abcdef')) {
      throw new Error('Production environment requires a unique MFA_ENCRYPTION_KEY.');
    }
    if (!trimmedUri) {
      throw new Error('Production environment requires MONGODB_URI (MongoDB Atlas).');
    }
  }

  return {
    ...parsed,
    MONGODB_URI: trimmedUri,
    COOKIE_DOMAIN: parsed.COOKIE_DOMAIN?.trim() || undefined,
    cookieSecureEffective: parsed.NODE_ENV === 'production' ? true : parsed.COOKIE_SECURE,
    corsOriginList: parsed.CORS_ORIGINS.split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
    databaseMode,
  };
}
