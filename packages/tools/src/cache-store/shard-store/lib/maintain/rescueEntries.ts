import type { StoreState } from '../../types/shardStore';
import type { Appender } from '../append/createAppender';
import { readRecord } from '../read/readRecord';

/**
 * Appends again the entries read this session whose newest record is in `shard`, the
 * next to be evicted (card `cs-4`), as of the caller's last catch-up. An entry whose
 * newest known record lies elsewhere is not touched, so an older value does not come
 * back over a newer one this process has seen; a `put` of another process between that
 * catch-up and the append loses to the rescued value (this module's `DETAIL.md`).
 * @returns How many entries were appended.
 */
export function rescueEntries(
  state: StoreState,
  appender: Appender,
  shard: number,
): number {
  let rescued = 0;
  for (const hex of state.readSlots) {
    const entry = state.index.get(hex);
    const slot = Buffer.from(hex, 'hex');
    const value =
      entry?.shard === shard
        ? readRecord(state.handles, entry, slot)
        : undefined;
    rescued +=
      value !== undefined && appender.append(slot, value) !== undefined ? 1 : 0;
  }
  return rescued;
}
