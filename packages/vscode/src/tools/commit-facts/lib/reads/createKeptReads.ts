/** How a read tells and is told. */
export interface ReadOptions {
  readonly signal: AbortSignal;
  /** To call when it failed, so that it is not kept. */
  readonly onFailure: () => void;
}

/**
 * Creates a memory of reads that go on when nobody waits for them any more.
 * @param most - How many are kept, the ones asked for last. The others are ended.
 */
export function createKeptReads<T>(most: number): {
  /** Gives the read of a key, and starts it when there is none. */
  of(key: string, start: (options: ReadOptions) => T): T;
  /** Whether the read of a key was started and is kept. */
  has(key: string): boolean;
  /** Ends and forgets the reads whose keys begin with a text. */
  forget(beginning: string): void;
} {
  const kept = new Map<string, { read: T; end: () => void }>();
  const drop = (key: string) => {
    kept.get(key)?.end();
    kept.delete(key);
  };
  const enter = (key: string, start: (options: ReadOptions) => T) => {
    const controller = new AbortController();
    const onFailure = () => {
      if (kept.get(key) === entry) {
        kept.delete(key);
      }
    };
    const read = start({ signal: controller.signal, onFailure });
    const entry = { read, end: () => controller.abort() };
    return entry;
  };
  return {
    of: (key, start) => {
      const entry = kept.get(key) ?? enter(key, start);
      // The order of the map is that of the last use.
      kept.delete(key);
      kept.set(key, entry);
      const [oldest = key] = kept.keys();
      if (kept.size > most) {
        drop(oldest);
      }
      return entry.read;
    },
    has: (key) => kept.has(key),
    forget: (beginning) =>
      [...kept.keys()].filter((key) => key.startsWith(beginning)).forEach(drop),
  };
}
