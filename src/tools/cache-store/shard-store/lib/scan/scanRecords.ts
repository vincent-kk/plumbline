import { FRAME_KIND } from '../../constants/frameKinds';
import { SCAN_LIMITS, SHARD_FORMAT } from '../../constants/shardFormat';
import type { ScanOutcome, ScannedEntry } from '../../types/shardStore';
import { checkFrame, type FrameCheck } from '../format/checkFrame';
import { createRecordFinder } from './utils/createRecordFinder';

const { recordMagic, recordHeaderBytes, slotBytes } = SHARD_FORMAT;

/**
 * Scans shard bytes for CRC-valid records (card `cs-6`). A record that runs past the
 * end stops the scan as one still being written, unless the bytes are `final` and a
 * valid record follows it; fewer bytes than a header stop it too. Damage and torn
 * records are passed over by searching for the next record magic. The scan does work
 * linear in the bytes: its checksum work stops at twice the bytes plus
 * `SCAN_LIMITS.crcSlackBytes`, which honest records never reach.
 * @param bytes - The shard's bytes from file offset `base`.
 * @param salt - The shard's salt, from its header.
 * @param final - Whether the bytes reach the end of the file; when not, a record
 *   that runs past them only means more bytes are needed.
 * @returns The records in order with their file offsets, where to resume, how many
 *   records were passed over, and whether the checksum work ran out.
 */
export function scanRecords(
  bytes: Buffer,
  salt: Uint8Array,
  base: number,
  final = true,
): ScanOutcome & { readonly exhausted: boolean } {
  const entries: ScannedEntry[] = [];
  const limit = 2 * bytes.length + SCAN_LIMITS.crcSlackBytes;
  let spent = 0;
  let corrupt = 0;
  const check = (offset: number): FrameCheck | undefined => {
    if (spent > limit) {
      return undefined;
    }
    const frame = checkFrame(bytes, offset, salt);
    spent += crcWork(frame);
    return frame;
  };
  const recordFollows = createRecordFinder(bytes, check);
  const stop = (to: number) => ({
    entries,
    scannedTo: base + to,
    corrupt,
    exhausted: spent > limit,
  });
  let at = 0;
  while (at < bytes.length) {
    const frame = check(at);
    if (frame === undefined) {
      return stop(at);
    }
    if (frame.kind === FRAME_KIND.record) {
      const slot = bytes.subarray(
        at + recordHeaderBytes,
        at + recordHeaderBytes + slotBytes,
      );
      entries.push({
        slot: slot.toString('hex'),
        offset: base + at,
        length: frame.length,
      });
      at += recordHeaderBytes + frame.length;
      continue;
    }
    if (
      frame.kind === FRAME_KIND.short ||
      (frame.kind === FRAME_KIND.partial && (!final || !recordFollows(at + 1)))
    ) {
      return stop(at);
    }
    corrupt += 1;
    const next = bytes.indexOf(recordMagic, at + 1);
    if (next < 0) {
      // Keep the last bytes, which may be the start of a magic still being written.
      return stop(Math.max(at + 1, bytes.length - 3));
    }
    at = next;
  }
  return stop(at);
}

/** The payload bytes whose CRC one frame check computed. */
function crcWork(frame: FrameCheck): number {
  return frame.kind === FRAME_KIND.record
    ? frame.length
    : frame.kind === FRAME_KIND.damaged
      ? frame.checked
      : 0;
}
