import { SHARD_FORMAT } from '../../constants/shardFormat';
import type { StoreState } from '../../types/shardStore';
import { listFolder } from '../files/listFolder';
import { readShardTail } from '../scan/readShardTail';
import { forgetShard } from './forgetShard';

/**
 * Brings `state` up to the folder (card `cs-6`). Shards gone from the folder are
 * forgotten with their entries and handles; every shard from the one before the newest
 * known up to the newest in the folder is scanned from where its last scan stopped, or
 * from its start when its salt shows the file was replaced; a record wins its slot when
 * its (shard, offset) is higher. Updating `state` is this function's purpose.
 */
export function catchUp(state: StoreState): void {
  const forget = (shard: number) => forgetShard(state, shard);
  const listing = listFolder(state.folder).shards;
  const present = new Set(listing);
  [...state.shards.keys()]
    .filter((shard) => !present.has(shard))
    .forEach(forget);
  const known = Math.max(-1, ...state.shards.keys());
  for (const shard of listing.filter((n) => n >= known - 1)) {
    let before = state.shards.get(shard);
    if (before !== undefined && before.version !== SHARD_FORMAT.version) {
      continue;
    }
    let tail = readShardTail(
      state.folder,
      shard,
      before?.scannedTo ?? SHARD_FORMAT.shardHeaderBytes,
    );
    if (
      tail !== undefined &&
      before !== undefined &&
      !tail.salt.equals(before.salt)
    ) {
      forget(shard);
      before = undefined;
      tail = readShardTail(state.folder, shard, SHARD_FORMAT.shardHeaderBytes);
    }
    if (tail === undefined) {
      continue;
    }
    state.shards.set(shard, {
      version: tail.version,
      salt: tail.salt,
      scannedTo: tail.scan.scannedTo,
    });
    for (const { slot, offset, length } of tail.scan.entries) {
      const held = state.index.get(slot);
      if (
        held === undefined ||
        held.shard < shard ||
        (held.shard === shard && held.offset < offset)
      ) {
        state.index.set(slot, { shard, offset, length });
      }
    }
  }
}
