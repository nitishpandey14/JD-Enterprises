import pino from 'pino';
import { redactMongoUri } from '@jd/database';
import type { AppEnv } from './env.js';

export function createLogger(env: Pick<AppEnv, 'NODE_ENV' | 'LOG_LEVEL'>) {
  return pino({
    level: env.NODE_ENV === 'test' ? 'silent' : env.LOG_LEVEL,
    redact: {
      paths: [
        'password',
        'newPassword',
        'currentPassword',
        'passwordHash',
        'token',
        'accessToken',
        'refreshToken',
        'secret',
        'MONGODB_URI',
        'INITIAL_SUPER_ADMIN_PASSWORD',
        'SEED_ADMIN_PASSWORD',
        'ADMIN_NEW_PASSWORD',
        'req.headers.authorization',
        'req.headers.cookie',
        'req.body.password',
        'req.body.newPassword',
        'req.body.currentPassword',
        'req.body.totpCode',
      ],
      censor: '[REDACTED]',
    },
    formatters: {
      level: (label) => ({ level: label }),
    },
  });
}

export function safeErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return redactMongoUri(error.message);
  }
  return 'Unknown error';
}
