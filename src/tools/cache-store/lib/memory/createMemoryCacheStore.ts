import type { CacheStats, CacheStore } from '../../types/cacheStore';

/** The most bytes of values in memory: a few hundred large files. A policy value without measurement. */
const MEMORY_MAX_BYTES = 64 * 1024 * 1024;

/**
 * Creates the in-memory cache store used where no disk store can be.
 * Nothing is written to disk. Entries live as long as the store object, but those unused for longest go when it holds too much:
 * it stands in for a whole session, and every commit brings new ones.
 * @param maxBytes - The most bytes of values that it holds.
 * @returns A store that copies values in and out, so callers cannot change what it holds.
 */
export function createMemoryCacheStore(
  maxBytes = MEMORY_MAX_BYTES,
): CacheStore {
  const entries = new Map<string, Uint8Array>();
  let bytes = 0;
  const remove = (name: string) => {
    bytes -= entries.get(name)?.byteLength ?? 0;
    entries.delete(name);
  };
  const slot = (namespace: string, key: Uint8Array) =>
    `${namespace}\0${Buffer.from(key).toString('hex')}`;
  return {
    get: async (namespace, key) => {
      const name = slot(namespace, key);
      const value = entries.get(name);
      if (value === undefined) {
        return undefined;
      }
      // The map keeps the order in which they came, so the first one is the longest unused.
      entries.delete(name);
      entries.set(name, value);
      return Uint8Array.from(value);
    },
    put: async (namespace, key, value) => {
      const name = slot(namespace, key);
      remove(name);
      entries.set(name, Uint8Array.from(value));
      bytes += value.byteLength;
      for (const oldest of entries.keys()) {
        if (bytes <= maxBytes) {
          return;
        }
        remove(oldest);
      }
    },
    stats: async (): Promise<CacheStats> => ({
      ...{ bytes, entries: entries.size },
    }),
  };
}
