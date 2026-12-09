// Serializes operations within the single API process. Repository persistence
// must be migrated to transactional database queries before horizontal scaling.
const tails = new Map<string, Promise<void>>();
export async function withKeyLock<T>(key: string, operation: () => Promise<T>): Promise<T> {
  const previous = tails.get(key) || Promise.resolve();
  let release!: () => void;
  const current = new Promise<void>(resolve => { release = resolve; });
  tails.set(key, current);
  await previous;
  try { return await operation(); }
  finally { release(); if (tails.get(key) === current) tails.delete(key); }
}
