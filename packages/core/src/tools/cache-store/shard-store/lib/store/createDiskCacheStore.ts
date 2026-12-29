import * as fs from 'node:fs';
import * as path from 'node:path';
import { FOLDER_MODE } from '../../constants/fileNames';
import { LOG_LINE } from '../../constants/logLines';
import {
  MAINTENANCE_DELAYS,
  ROLL_BYTES,
  SHARD_FORMAT,
} from '../../constants/shardFormat';
import type {
  DiskCacheStore,
  DiskCacheStoreOptions,
  IndexReport,
  MaintenanceReport,
  StoreState,
} from '../../types/shardStore';
import { createMemoryCacheStore } from '#core/tools/cache-store/lib/memory/createMemoryCacheStore';
import type { CacheStore } from '#core/tools/cache-store/types/cacheStore';
import { createAppender } from '../append/createAppender';
import { errorCode } from '../files/errorCode';
import { readHostIdentity } from '../files/readHostIdentity';
import { tempFileName } from '../files/tempFileName';
import { slotHash } from '../format/slotHash';
import { buildIndex } from '../index/buildIndex';
import { removeFile } from '../maintain/removeFile';
import { runMaintenance } from '../maintain/runMaintenance';
import { createHandleCache } from '../read/createHandleCache';
import { readRecord } from '../read/readRecord';
import { catchUp } from './catchUp';

/** The report of an index that could not be loaded, or of a store closed first. */
const EMPTY_REPORT: IndexReport = {
  shards: 0,
  entries: 0,
  fromIndexFiles: 0,
  scanned: 0,
  ms: 0,
};

/** The report of a pass that did not run because the store was closed. */
const EMPTY_MAINTENANCE: MaintenanceReport = {
  diskBytes: 0,
  evictedForSize: [],
  evictedIdle: [],
  rescuedEntries: 0,
  indexFilesWritten: 0,
  tempsRemoved: 0,
  restarted: false,
  ms: 0,
};

/**
 * A timer that keeps the process alive only for a task that is due at once, such as the load of the index: a short program
 * that waits for `ready` would else end before it, without a word.
 */
const laterByTimer = (task: () => void, delayMs: number) => {
  const timer = setTimeout(task, delayMs);
  if (delayMs > 0) {
    timer.unref();
  }
  return { cancel: () => clearTimeout(timer) };
};

/** Whether `pid` lives: signal 0 succeeds, or is refused for lack of permission. */
const isAliveBySignal = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error instanceof Error && 'code' in error && error.code === 'EPERM';
  }
};

/**
 * Creates the disk store over `folder` (cards `cs-3` to `cs-9`). The index loads in a
 * deferred task; until it is ready `get` misses at once. `put` appends one record and,
 * once ready, catches up so its own record is indexed; a `get` that misses catches up
 * once before it answers. Neither ever throws or deletes a file: maintenance runs 10
 * seconds after `ready`, 5 seconds after this process creates a shard, and every 6
 * hours, each pass after the one before. Once closed it reads, writes and schedules
 * nothing, and `ready` settles. After a hard link fails it keeps the session's writes
 * in memory (card `cs-4`).
 * @returns The store; throws only when the folder cannot be created.
 */
export function createDiskCacheStore({
  folder,
  limits,
  now = Date.now,
  rollBytes = ROLL_BYTES,
  defer = laterByTimer,
  log,
  isAlive = isAliveBySignal,
}: DiskCacheStoreOptions): DiskCacheStore {
  fs.mkdirSync(folder, { recursive: true, mode: FOLDER_MODE });
  const identity = readHostIdentity();
  const tempName = () => tempFileName(identity, process.pid);
  const handles = createHandleCache(folder);
  const state: StoreState = {
    folder,
    index: new Map(),
    shards: new Map(),
    readSlots: new Set(),
    handles,
  };
  const pending = new Set<{ cancel(): void }>();
  let closed = false;
  /** Whether it was told that nothing can be written. */
  let hasFailed = false;
  /** Set once a hard link fails: the session's writes go here instead (card `cs-4`). */
  let memory: CacheStore | undefined;
  const later = (task: () => void, delayMs: number) => {
    if (closed) {
      return { cancel: () => {} };
    }
    const handle = defer(() => {
      pending.delete(handle);
      task();
    }, delayMs);
    pending.add(handle);
    return handle;
  };
  let soon: { due: number; handle: { cancel(): void } } | undefined;
  /** Asks for a pass within `delayMs`, keeping an earlier one already asked for. */
  const passWithin = (delayMs: number) => {
    const due = now() + delayMs;
    if (soon !== undefined && soon.due <= due) {
      return;
    }
    soon?.handle.cancel();
    const handle = later(() => {
      soon = undefined;
      maintainAlone();
    }, delayMs);
    soon = { due, handle };
  };
  const appender = createAppender({
    folder,
    rollBytes,
    tempName,
    onRoll: ({ created, temp, linkError }) => {
      later(() => removeFile(path.join(folder, temp)), 0);
      if (linkError !== undefined && memory === undefined) {
        memory = createMemoryCacheStore();
        log?.(LOG_LINE.diskWritesUnavailable(linkError));
      }
      if (created) {
        passWithin(MAINTENANCE_DELAYS.afterNewShardMs);
      }
    },
    onFailure: (error) => {
      if (!hasFailed) {
        hasFailed = true;
        log?.(LOG_LINE.writeFailed(errorCode(error)));
      }
    },
  });
  let isReady = false;
  let resolveReady: (report: IndexReport) => void = () => {};
  const ready = new Promise<IndexReport>((resolve) => (resolveReady = resolve));
  later(() => {
    buildIndex(folder, { useIndexFiles: true })
      .then(({ index, shards, report }) => {
        index.forEach((entry, slot) => state.index.set(slot, entry));
        shards.forEach((shard, number) => state.shards.set(number, shard));
        catchUp(state);
        return { ...report, entries: state.index.size };
      })
      .catch(() => EMPTY_REPORT)
      .then((report) => {
        if (closed) {
          resolveReady(EMPTY_REPORT);
          return;
        }
        isReady = true;
        log?.(LOG_LINE.ready(report));
        resolveReady(report);
      });
  }, 0);
  let previous: Promise<unknown> = ready;
  const maintain = (): Promise<MaintenanceReport> => {
    const pass = previous.then(() => {
      if (closed) {
        return EMPTY_MAINTENANCE;
      }
      const context = {
        appender,
        limits: limits(),
        now: now(),
        self: identity,
        tempName,
        isAlive,
      };
      const report = runMaintenance(state, context);
      log?.(LOG_LINE.maintenance(report));
      return report;
    });
    previous = pass.catch(() => undefined);
    return pass;
  };
  /** Runs a pass that nobody waits for. */
  const maintainAlone = () =>
    void maintain().catch((error: unknown) =>
      log?.(LOG_LINE.maintenanceFailed(errorCode(error))),
    );
  const periodic = () => {
    maintainAlone();
    later(periodic, MAINTENANCE_DELAYS.everyMs);
  };
  void ready.then(() => {
    passWithin(MAINTENANCE_DELAYS.afterReadyMs);
    later(periodic, MAINTENANCE_DELAYS.everyMs);
  });
  const safely = <T>(work: () => T, fallback: T) => {
    try {
      return work();
    } catch {
      return fallback;
    }
  };
  return {
    ready,
    maintain,
    get: async (namespace, key) =>
      (closed ? undefined : await memory?.get(namespace, key)) ??
      safely(() => {
        if (!isReady || closed) {
          return undefined;
        }
        const slot = slotHash(namespace, key);
        const hex = slot.toString('hex');
        if (!state.index.has(hex)) {
          catchUp(state);
        }
        const entry = state.index.get(hex);
        const value =
          entry === undefined ? undefined : readRecord(handles, entry, slot);
        if (value === undefined) {
          state.index.delete(hex);
          return undefined;
        }
        state.readSlots.add(hex);
        return value;
      }, undefined),
    put: async (namespace, key, value) => {
      if (closed) {
        return;
      }
      if (memory === undefined) {
        safely(() => {
          if (
            appender.append(slotHash(namespace, key), value) !== undefined &&
            isReady
          ) {
            catchUp(state);
          }
        }, undefined);
      }
      await memory?.put(namespace, key, value);
    },
    stats: async () => {
      let bytes = 0;
      state.index.forEach(
        (entry) => (bytes += entry.length - SHARD_FORMAT.slotBytes),
      );
      return { entries: state.index.size, bytes };
    },
    close: () => {
      closed = true;
      resolveReady(EMPTY_REPORT);
      pending.forEach((handle) => handle.cancel());
      pending.clear();
      appender.close();
      handles.close();
    },
  };
}
