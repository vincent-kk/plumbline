/** Namespace and byte counters of a cache store. */
export interface CacheStats {
  /** Value bytes held, without keys or bookkeeping. */
  readonly bytes: number;
  /** Entries held, one per namespace and key. */
  readonly entries: number;
}

/**
 * The shared cache store (card `cs-2`): opaque byte entries found by namespace and key.
 * The memory store and the disk store implement the same interface.
 */
export interface CacheStore {
  /**
   * Reads an entry.
   * @param namespace The area of the feature that wrote it, such as `blame`.
   * @param key The key bytes; compared byte for byte.
   * @returns A copy of the value, or `undefined` for a miss or an entry that failed its check.
   */
  get(namespace: string, key: Uint8Array): Promise<Uint8Array | undefined>;
  /**
   * Stores an entry; a later `put` of the same namespace and key wins.
   * Never rejects: a lost write reads as a miss.
   */
  put(namespace: string, key: Uint8Array, value: Uint8Array): Promise<void>;
  /** Counts the entries and value bytes held. */
  stats(): Promise<CacheStats>;
}
