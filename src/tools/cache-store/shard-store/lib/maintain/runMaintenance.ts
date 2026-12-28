import * as fs from 'node:fs';
import * as path from 'node:path';
import { SHARD_FILE_KIND } from '../../constants/fileNames';
import { SHARD_FORMAT } from '../../constants/shardFormat';
import type {
  MaintenanceReport,
  ShardLimits,
  StoreState,
} from '../../types/shardStore';
import type { Appender } from '../append/createAppender';
import { listFolder, type FolderListing } from '../files/listFolder';
import type { HostIdentity } from '../files/readHostIdentity';
import { shardFileName } from '../format/shardFileName';
import { indexShard } from '../index/indexShard';
import { isIndexFileCurrent } from '../index/isIndexFileCurrent';
import { catchUp } from '../store/catchUp';
import { evictShard } from './evictShard';
import { removeFile } from './removeFile';
import { rescueEntries } from './rescueEntries';
import { sweepTemps } from './sweepTemps';

/** What a pass needs beyond the store's state. */
export interface MaintenanceContext {
  readonly appender: Appender;
  readonly limits: ShardLimits;
  readonly now: number;
  readonly self: HostIdentity;
  readonly tempName: () => string;
  readonly isAlive: (pid: number) => boolean;
}

/** The size and modification time of a store file; `undefined` when it is gone. */
const statOf = (folder: string, name: string) => {
  try {
    const stat = fs.statSync(path.join(folder, name));
    return { size: stat.size, mtimeMs: stat.mtimeMs };
  } catch {
    return undefined;
  }
};

/** Shards and index files of `listing` together, in bytes. */
const totalBytes = (folder: string, listing: FolderListing) =>
  [
    ...listing.shards.map((n) => shardFileName(n, SHARD_FILE_KIND.shard)),
    ...listing.indexes.map((n) => shardFileName(n, SHARD_FILE_KIND.index)),
  ]
    .map((name) => statOf(folder, name)?.size ?? 0)
    .reduce((sum, size) => sum + size, 0);

/**
 * Runs one maintenance pass in the order of this module's `DETAIL.md`: the end of
 * numbering, index files without a shard, missing or failing index files, last use,
 * idle shards, the size limit with rescue, and temporary files. Never called from `get` or `put`.
 * Updating `state` and the folder is this function's purpose.
 * @returns What the pass did.
 */
export function runMaintenance(
  state: StoreState,
  context: MaintenanceContext,
): MaintenanceReport {
  const started = performance.now();
  const { folder } = state;
  const { limits, now } = context;
  let listing = listFolder(folder);
  const last = statOf(
    folder,
    shardFileName(SHARD_FORMAT.lastShard, SHARD_FILE_KIND.shard),
  );
  const restarted = last !== undefined;
  if (restarted) {
    context.appender.close();
    listing.shards.forEach((shard) => evictShard(state, shard));
    listing = listFolder(folder);
  }
  const shardSet = new Set(listing.shards);
  listing.indexes
    .filter((shard) => !shardSet.has(shard))
    .forEach((shard) =>
      removeFile(
        path.join(folder, shardFileName(shard, SHARD_FILE_KIND.index)),
      ),
    );
  const newest = listing.shards.at(-1);
  const closed = listing.shards.filter((shard) => shard !== newest);
  let indexFilesWritten = 0;
  for (const shard of closed.filter((n) => !isIndexFileCurrent(folder, n))) {
    const temp = context.tempName();
    if (indexShard(folder, shard, temp)) {
      indexFilesWritten += 1;
    } else {
      removeFile(path.join(folder, temp));
    }
  }
  const read = new Set(
    [...state.readSlots].map((slot) => state.index.get(slot)?.shard),
  );
  for (const shard of listing.shards.filter((n) => read.has(n))) {
    try {
      fs.utimesSync(
        path.join(folder, shardFileName(shard, SHARD_FILE_KIND.shard)),
        now / 1000,
        now / 1000,
      );
    } catch {
      // A shard another process just evicted.
    }
  }
  const evictedIdle = closed.filter((shard) => {
    const stat = statOf(folder, shardFileName(shard, SHARD_FILE_KIND.shard));
    return (
      stat !== undefined &&
      now - stat.mtimeMs > limits.maxIdleMs &&
      evictShard(state, shard)
    );
  });
  const evictedForSize: number[] = [];
  let rescuedEntries = 0;
  for (const shard of closed.filter((n) => !evictedIdle.includes(n))) {
    if (totalBytes(folder, listFolder(folder)) <= limits.maxBytes) {
      break;
    }
    catchUp(state);
    rescuedEntries += rescueEntries(state, context.appender, shard);
    catchUp(state);
    if (evictShard(state, shard)) {
      evictedForSize.push(shard);
    }
  }
  const tempsRemoved = sweepTemps(
    folder,
    listFolder(folder).temps,
    context.self,
    now,
    context.isAlive,
  );
  return {
    diskBytes: totalBytes(folder, listFolder(folder)),
    evictedForSize,
    evictedIdle,
    rescuedEntries,
    indexFilesWritten,
    tempsRemoved,
    restarted,
    ms: performance.now() - started,
  };
}
