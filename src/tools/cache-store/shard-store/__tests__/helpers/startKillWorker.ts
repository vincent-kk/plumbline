import { createDiskCacheStore } from '../../lib/store/createDiskCacheStore';
import type { KillWorkerConfig } from './killConfig';
import { runKillReader } from './runKillReader';
import { runKillWriter } from './runKillWriter';

/**
 * Starts this process as one kill-test worker and keeps it alive until it is killed:
 * the store's timers do not hold a process open on their own.
 */
export function startKillWorker(config: KillWorkerConfig): void {
  setInterval(() => undefined, 60_000);
  const store = createDiskCacheStore({
    folder: config.folder,
    limits: () => config.limits,
    rollBytes: config.rollBytes,
  });
  void store.ready.then(() =>
    config.role === 'writer'
      ? runKillWriter(config, store)
      : runKillReader(config, store),
  );
}
