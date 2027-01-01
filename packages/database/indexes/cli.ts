import { loadWorkspaceEnv } from '../src/load-env.js';
import { connectDatabase, disconnectDatabase, redactMongoUri } from '../src/connection.js';
import { syncAllIndexes } from './sync.js';

loadWorkspaceEnv();

async function main(): Promise<void> {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.error('[db:indexes] MONGODB_URI is required.');
    process.exit(1);
  }

  console.info(`[db:indexes] Connecting to ${redactMongoUri(uri)}...`);
  await connectDatabase(uri, process.env.MONGODB_DB_NAME);
  const summary = await syncAllIndexes();
  console.info(`[db:indexes] Synchronized indexes for ${summary.length} collections:`);
  for (const item of summary) {
    console.info(`  - ${item.collectionName}: ${item.indexes.join(', ')}`);
  }
  await disconnectDatabase();
}

main().catch(async (err) => {
  console.error('[db:indexes] Failed:', err instanceof Error ? err.message : err);
  await disconnectDatabase();
  process.exit(1);
});
