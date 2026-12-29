import { FRAME_KIND } from '#core/tools/cache-store/shard-store/constants/frameKinds';
import { SHARD_FORMAT } from '#core/tools/cache-store/shard-store/constants/shardFormat';
import type { FrameCheck } from '../../format/checkFrame';

/**
 * Answers, for offsets asked in increasing order, whether a complete record starts
 * after the offset. It remembers the record it found and how far it searched, so one
 * scan checks each record magic at most once (card `cs-6`).
 * @param bytes - The bytes being scanned.
 * @param check - Checks the frame at an offset; `undefined` once the scan's checksum
 *   work is spent, which ends the search with `false`.
 * @returns The question, to be asked with offsets that never decrease.
 */
export function createRecordFinder(
  bytes: Buffer,
  check: (at: number) => FrameCheck | undefined,
): (from: number) => boolean {
  let found = -1;
  let searched = 0;
  return (from) => {
    if (found >= from) {
      return true;
    }
    const { recordMagic } = SHARD_FORMAT;
    let at = bytes.indexOf(recordMagic, Math.max(from, searched));
    for (; at >= 0; at = bytes.indexOf(recordMagic, at + 1)) {
      searched = at + 1;
      const frame = check(at);
      if (frame === undefined) {
        return false;
      }
      if (frame.kind === FRAME_KIND.record) {
        found = at;
        return true;
      }
    }
    searched = bytes.length;
    return false;
  };
}
