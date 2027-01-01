import { loadWorkspaceEnv } from '../src/load-env.js';
import { connectDatabase, disconnectDatabase, redactMongoUri } from '../src/connection.js';
import { resetSuperAdminPassword } from './admin.seeder.js';

loadWorkspaceEnv();

async function main(): Promise<void> {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.error('[admin:reset-password] MONGODB_URI is required.');
    process.exit(1);
  }

  console.info(`[admin:reset-password] Connecting to ${redactMongoUri(uri)}...`);
  await connectDatabase(uri, process.env.MONGODB_DB_NAME);

  const result = await resetSuperAdminPassword();
  console.info(
    `[admin:reset-password] Password updated securely for Super Admin "${result.email}". Active sessions revoked: ${result.sessionsRevoked}. Unset ADMIN_NEW_PASSWORD from your environment.`,
  );

  await disconnectDatabase();
}

main().catch(async (err) => {
  console.error('[admin:reset-password] Failed:', err instanceof Error ? err.message : err);
  await disconnectDatabase();
  process.exit(1);
});
