import { createDiskCacheStore, type ShardLimits } from '../shard-store';
import type { CacheStore } from '../types/cacheStore';
import { createMemoryCacheStore } from './memory/createMemoryCacheStore';

/** How a log line ends when the memory store is used. */
const IN_MEMORY = 'results stay in memory';

/** The log line of a cache folder that cannot be made, before its code. */
const FOLDER_UNAVAILABLE_LOG = 'cache folder unavailable';

/** The log line of a host without a user cache folder, before what follows. */
const NO_FOLDER_LOG = 'no user cache folder on this host';

/** The code logged for an error that has none. */
const UNKNOWN_CODE = 'error';

/** The cache store that a program hands to its engine; it chooses its kind on the first `open`. */
export interface OpenedCacheStore extends CacheStore {
  /** Opens the disk store over the folder, or the memory store; later calls do nothing. */
  open(): void;
  /** Resolves once the store opened by `open` is ready. */
  readonly ready: Promise<void>;
  dispose(): void;
}

/**
 * Creates the cache store of a program (card `cs-9`): nothing is made until `open`, which
 * opens the disk store over `folder` or, when there is no folder or it cannot be made,
 * the memory store with one log line. Before `open` every lookup misses.
 * @param folder - The user cache folder, or `undefined` on a host without one.
 * @param limits - Read at every maintenance pass.
 */
export function openCacheStore({
  folder,
  limits,
  log,
}: {
  folder: string | undefined;
  limits: () => ShardLimits;
  log: (line: string) => void;
}): OpenedCacheStore {
  let inner: CacheStore | undefined;
  let dispose = () => {};
  let markReady: () => void = () => {};
  const ready = new Promise<void>((resolve) => (markReady = resolve));
  const open = () => {
    if (inner !== undefined) {
      return;
    }
    if (folder !== undefined) {
      try {
        const disk = createDiskCacheStore({ folder, limits, log });
        inner = disk;
        dispose = () => disk.close();
        void disk.ready.then(() => markReady());
        return;
      } catch (error) {
        const code =
          error instanceof Error && 'code' in error ? error.code : UNKNOWN_CODE;
        log(`${FOLDER_UNAVAILABLE_LOG} (${String(code)}); ${IN_MEMORY}`);
      }
    } else {
      log(`${NO_FOLDER_LOG}; ${IN_MEMORY}`);
    }
    inner = createMemoryCacheStore();
    markReady();
  };
  return {
    open,
    ready,
    get: async (namespace, key) => inner?.get(namespace, key),
    put: async (namespace, key, value) => inner?.put(namespace, key, value),
    stats: async () => (await inner?.stats()) ?? { entries: 0, bytes: 0 },
    dispose: () => dispose(),
  };
}
