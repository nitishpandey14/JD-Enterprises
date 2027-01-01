import { loadWorkspaceEnv } from '../src/load-env.js';
import { connectDatabase, disconnectDatabase, redactMongoUri } from '../src/connection.js';
import { syncAllIndexes } from '../indexes/sync.js';
import { bootstrapSuperAdmin } from './admin.seeder.js';

loadWorkspaceEnv();

async function main(): Promise<void> {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.error('[admin:bootstrap] MONGODB_URI is required.');
    process.exit(1);
  }

  console.info(`[admin:bootstrap] Connecting to ${redactMongoUri(uri)}...`);
  await connectDatabase(uri, process.env.MONGODB_DB_NAME);
  await syncAllIndexes();

  const result = await bootstrapSuperAdmin();
  if (result.created) {
    console.info(
      `[admin:bootstrap] One-time Super Admin created for "${result.email}". Unset INITIAL_SUPER_ADMIN_PASSWORD from runtime environment variables and complete mandatory TOTP MFA enrollment on first sign-in.`,
    );
  } else {
    console.info(
      `[admin:bootstrap] Skipped: a Super Admin account already exists in MongoDB ("${result.email}").`,
    );
  }

  await disconnectDatabase();
}

main().catch(async (err) => {
  console.error('[admin:bootstrap] Failed:', err instanceof Error ? err.message : err);
  await disconnectDatabase();
  process.exit(1);
});
