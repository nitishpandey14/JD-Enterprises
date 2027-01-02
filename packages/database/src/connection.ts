
import mongoose, { type ConnectOptions } from 'mongoose';

let isConfigured = false;
let shutdownHooksAttached = false;

/**
 * Redacts embedded credentials from MongoDB / Atlas connection strings so secrets
 * are never leaked into logs, error messages, or health endpoints.
 */
export function redactMongoUri(uri: string): string {
  return uri.replace(/(mongodb(?:\+srv)?:\/\/)([^@/]+@)/i, '$1[REDACTED]@');
}

export function validateMongoUri(
  uri: string,
): { valid: boolean; isAtlas: boolean; reason?: string } {
  const trimmed = uri.trim();

  if (!trimmed) {
    return {
      valid: false,
      isAtlas: false,
      reason: 'MONGODB_URI cannot be empty',
    };
  }

  if (!/^mongodb(\+srv)?:\/\/.+/i.test(trimmed)) {
    return {
      valid: false,
      isAtlas: false,
      reason: 'MONGODB_URI must start with mongodb:// or mongodb+srv://',
    };
  }

  const isAtlas =
    /^mongodb\+srv:\/\//i.test(trimmed) || /\.mongodb\.net/i.test(trimmed);

  return { valid: true, isAtlas };
}

export function configureMongoose(): void {
  if (isConfigured) {
    return;
  }

  // Security: prevent object query operator injection via Mongoose filters
  mongoose.set('sanitizeFilter', true);
  mongoose.set('strictQuery', true);

  isConfigured = true;
}

export interface ConnectDatabaseOptions {
  uri: string;
  dbName?: string;
  serverSelectionTimeoutMS?: number;
  maxPoolSize?: number;
}

export async function connectDatabase(
  uriOrOptions: string | ConnectDatabaseOptions,
  legacyDbName?: string,
): Promise<typeof mongoose> {
  configureMongoose();

  const opts: ConnectDatabaseOptions =
    typeof uriOrOptions === 'string'
      ? { uri: uriOrOptions, dbName: legacyDbName }
      : uriOrOptions;

  const check = validateMongoUri(opts.uri);

  if (!check.valid) {
    throw new Error(check.reason ?? 'Invalid MongoDB connection URI');
  }

  if (mongoose.connection.readyState === 1) {
    return mongoose;
  }

  const connectionOptions: ConnectOptions = {
    dbName: opts.dbName,
    autoIndex: process.env.NODE_ENV !== 'production',
    serverSelectionTimeoutMS: opts.serverSelectionTimeoutMS ?? 8000,
    maxPoolSize: opts.maxPoolSize ?? (check.isAtlas ? 20 : 10),
    retryWrites: true,
  };

  return mongoose.connect(opts.uri, connectionOptions);
}

export async function disconnectDatabase(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}

export function registerDatabaseShutdownHooks(
  onBeforeDisconnect?: () => Promise<void>,
): void {
  if (shutdownHooksAttached) {
    return;
  }

  shutdownHooksAttached = true;

  const handleSignal = async (signal: string) => {
    try {
      if (onBeforeDisconnect) {
        await onBeforeDisconnect();
      }

      await disconnectDatabase();

      console.info(`[database] Disconnected cleanly on ${signal}`);
      process.exit(0);
    } catch (err) {
      console.error(
        `[database] Shutdown error on ${signal}:`,
        err instanceof Error ? redactMongoUri(err.message) : 'Unknown error',
      );

      process.exit(1);
    }
  };

  process.once('SIGINT', () => void handleSignal('SIGINT'));
  process.once('SIGTERM', () => void handleSignal('SIGTERM'));
}

export function getDatabaseConnectionState(): 'connected' | 'disconnected' {
  return mongoose.connection.readyState === 1 ? 'connected' : 'disconnected';
}

export async function pingDatabase(): Promise<{
  ok: boolean;
  latencyMs: number;
}> {
  if (mongoose.connection.readyState !== 1 || !mongoose.connection.db) {
    return { ok: false, latencyMs: -1 };
  }

  const start = Date.now();

  await mongoose.connection.db.admin().ping();

  return {
    ok: true,
    latencyMs: Date.now() - start,
  };
}
