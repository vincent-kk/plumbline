import { setImmediate as nextTurn } from 'node:timers/promises';
import { SHARD_FORMAT } from '../../constants/shardFormat';
import type {
  IndexEntry,
  IndexReport,
  ShardState,
} from '../../types/shardStore';
import { listFolder } from '../files/listFolder';
import { loadShard } from './loadShard';

/**
 * Builds the index of every shard in `folder`, oldest first, so the record with the
 * highest (shard, offset) of each slot wins (card `cs-6`). Closed shards load from
 * their index files when `useIndexFiles` is set; the newest shard is always scanned.
 * It yields to the event loop between shards.
 * @returns The index by slot, the state of each shard read, and a report.
 */
export async function buildIndex(
  folder: string,
  { useIndexFiles }: { useIndexFiles: boolean },
): Promise<{
  index: Map<string, IndexEntry>;
  shards: Map<number, ShardState>;
  report: IndexReport;
}> {
  const started = performance.now();
  const listing = listFolder(folder);
  const newest = listing.shards.at(-1);
  const index = new Map<string, IndexEntry>();
  const shards = new Map<number, ShardState>();
  let fromIndexFiles = 0;
  let scanned = 0;
  for (const shard of listing.shards) {
    await nextTurn();
    const useFile =
      useIndexFiles && shard !== newest && listing.indexes.includes(shard);
    const load = loadShard(folder, shard, useFile);
    if (load === undefined) {
      continue;
    }
    const { entries, fromIndexFile, ...state } = load;
    shards.set(shard, state);
    const current = state.version === SHARD_FORMAT.version;
    fromIndexFiles += current && fromIndexFile ? 1 : 0;
    scanned += current && !fromIndexFile ? 1 : 0;
    for (const { slot, offset, length } of entries) {
      index.set(slot, { shard, offset, length });
    }
  }
  const report = {
    shards: listing.shards.length,
    entries: index.size,
    fromIndexFiles,
    scanned,
    ms: performance.now() - started,
  };
  return { index, shards, report };
}
