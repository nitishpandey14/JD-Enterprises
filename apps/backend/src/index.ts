import {
  connectDatabase,
  disconnectDatabase,
  redactMongoUri,
  syncAllIndexes,
} from '@jd/database';
import { createApp } from './app.js';
import { loadEnv } from './config/env.js';
import { createLogger, safeErrorMessage } from './config/logger.js';
import { runStartupAdminBootstrap } from './services/bootstrap.service.js';

async function bootstrap(): Promise<void> {
  const env = loadEnv();
  const logger = createLogger(env);

  if (env.MONGODB_URI) {
    try {
      await connectDatabase({
        uri: env.MONGODB_URI,
        dbName: env.MONGODB_DB_NAME,
      });
      logger.info(
        {
          databaseMode: env.databaseMode,
          dbName: env.MONGODB_DB_NAME,
          uri: redactMongoUri(env.MONGODB_URI),
        },
        'Connected to MongoDB',
      );
      if (env.NODE_ENV !== 'production') {
        const synced = await syncAllIndexes();
        logger.info({ collections: synced.length }, 'Synchronized Mongoose schema indexes');
      }
      try {
        await runStartupAdminBootstrap(env, logger);
      } catch (bootstrapError) {
        logger.error(
          { reason: safeErrorMessage(bootstrapError) },
          'Super Admin bootstrap check failed',
        );
        if (env.NODE_ENV === 'production') {
          process.exit(1);
        }
      }
    } catch (error) {
      logger.error(
        { databaseMode: env.databaseMode, reason: safeErrorMessage(error) },
        'MongoDB startup connection failed',
      );
      if (env.NODE_ENV === 'production') {
        process.exit(1);
      }
    }
  } else {
    logger.info('MONGODB_URI not set; starting API foundation in standby DB mode.');
  }

  const app = createApp(env);
  const server = app.listen(env.BACKEND_PORT, () => {
    logger.info(
      { port: env.BACKEND_PORT, apiBase: '/api/v1' },
      `JD Enterprises API listening on http://localhost:${env.BACKEND_PORT}/api/v1`,
    );
  });

  const shutdown = async (signal: string) => {
    logger.info({ signal }, 'Shutting down HTTP server and database connections...');
    server.close(async () => {
      await disconnectDatabase();
      logger.info('Shutdown complete.');
      process.exit(0);
    });
  };

  process.once('SIGINT', () => void shutdown('SIGINT'));
  process.once('SIGTERM', () => void shutdown('SIGTERM'));
}

void bootstrap();
