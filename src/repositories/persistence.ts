import mongoose from 'mongoose';
import { db } from './dataStore.js';

// Compatibility persistence for the existing synchronous repository. Run one
// API process with its embedded scheduler; multiple map caches are not coherent.
let pending: Promise<void> = Promise.resolve();
let failure: unknown;
export async function flushRepository(): Promise<void> {
  await pending;
  if (failure) throw Object.assign(new Error('Database write failed; restart after restoring database connectivity'), { status: 503 });
}
export async function initializeRepository(): Promise<void> {
  const database = mongoose.connection.db;
  if (!database) throw new Error('MongoDB must be connected before loading records');
  for (const [name, map] of Object.entries(db)) {
    if (!(map instanceof Map)) continue;
    const collection = database.collection<{_id: string; value: any}>(`belzo_${name}`);
    for (const record of await collection.find({}).toArray()) map.set(record._id, record.value);
    const enqueue = (operation: () => Promise<unknown>) => {
      if (failure) throw Object.assign(new Error('Database unavailable'), { status: 503 });
      pending = pending.then(operation).then(() => undefined).catch(error => { failure = error; console.error('[Repository] Persistence failed for', name); });
    };
    const originalSet = map.set.bind(map);
    const originalDelete = map.delete.bind(map);
    map.set = (key: string, value: any) => {
      const snapshot = structuredClone(value);
      enqueue(() => collection.replaceOne({ _id: key }, { value: snapshot }, { upsert: true }));
      return originalSet(key, value);
    };
    map.delete = (key: string) => {
      enqueue(() => collection.deleteOne({ _id: key }));
      return originalDelete(key);
    };
    map.clear = () => { throw new Error('Bulk clearing live records is disabled'); };
  }
}
