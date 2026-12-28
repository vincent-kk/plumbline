import { FRAME_KIND } from '../../constants/frameKinds';
import { SHARD_FORMAT } from '../../constants/shardFormat';
import type { IndexEntry } from '../../types/shardStore';
import { checkFrame } from '../format/checkFrame';
import type { HandleCache } from './createHandleCache';

const { recordHeaderBytes, slotBytes } = SHARD_FORMAT;

/**
 * Reads the value of the record `entry` points to and checks it whole: magic, the
 * expected length, the CRC with its shard's salt, and `slot` (card `cs-6`).
 * @returns A copy of the value, or `undefined` for a miss: a deleted shard, damage, or
 *   a record of another slot.
 */
export function readRecord(
  handles: HandleCache,
  entry: IndexEntry,
  slot: Uint8Array,
): Uint8Array | undefined {
  try {
    const salt = handles.salt(entry.shard);
    const bytes = handles.read(
      entry.shard,
      entry.offset,
      recordHeaderBytes + entry.length,
    );
    if (salt === undefined || bytes === undefined) {
      return undefined;
    }
    const frame = checkFrame(bytes, 0, salt);
    const payload = bytes.subarray(recordHeaderBytes);
    return frame.kind === FRAME_KIND.record &&
      frame.length === entry.length &&
      payload.subarray(0, slotBytes).equals(slot)
      ? Uint8Array.from(payload.subarray(slotBytes))
      : undefined;
  } catch {
    return undefined;
  }
}
