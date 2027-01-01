import { loadWorkspaceEnv } from '../src/load-env.js';
import { connectDatabase, disconnectDatabase, redactMongoUri } from '../src/connection.js';
import { syncAllIndexes } from '../indexes/sync.js';
import { runSeeders } from './index.js';

loadWorkspaceEnv();

async function main(): Promise<void> {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.error('[db:seed] MONGODB_URI is required.');
    process.exit(1);
  }

  console.info(`[db:seed] Connecting to ${redactMongoUri(uri)}...`);
  await connectDatabase(uri, process.env.MONGODB_DB_NAME);
  await syncAllIndexes();
  const summary = await runSeeders();
  console.info('[db:seed] Seeding completed:', JSON.stringify(summary));
  await disconnectDatabase();
}

main().catch(async (err) => {
  console.error('[db:seed] Failed:', err instanceof Error ? err.message : err);
  await disconnectDatabase();
  process.exit(1);
});
