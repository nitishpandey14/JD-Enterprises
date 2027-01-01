import mongoose from 'mongoose';
import '../schemas/index.js';

export interface SyncedModelIndexes {
  modelName: string;
  collectionName: string;
  indexes: string[];
}

/**
 * Explicitly registers all 20 schemas and synchronizes their indexes
 * against MongoDB Atlas or local MongoDB.
 */
export async function syncAllIndexes(): Promise<SyncedModelIndexes[]> {
  const results: SyncedModelIndexes[] = [];
  const modelNames = mongoose.modelNames().sort();

  for (const name of modelNames) {
    const model = mongoose.model(name);
    await model.syncIndexes();
    const rawIndexes = await model.collection.indexes();
    results.push({
      modelName: name,
      collectionName: model.collection.collectionName,
      indexes: rawIndexes.map((idx) => idx.name ?? 'unnamed'),
    });
  }

  return results;
}
