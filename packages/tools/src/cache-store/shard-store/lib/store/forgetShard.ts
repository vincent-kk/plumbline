import type { StoreState } from '../../types/shardStore';

/**
 * Drops a shard that left the folder or was replaced: its state, its read handle and
 * every index entry in it. Updating `state` is this function's purpose.
 */
export function forgetShard(state: StoreState, shard: number): void {
  state.shards.delete(shard);
  state.handles.forget(shard);
  state.index.forEach((entry, slot) => {
    if (entry.shard === shard) {
      state.index.delete(slot);
    }
  });
}
