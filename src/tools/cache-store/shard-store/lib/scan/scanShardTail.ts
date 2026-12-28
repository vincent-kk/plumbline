import { SCAN_LIMITS } from '../../constants/shardFormat';
import type { ScanOutcome, ScannedEntry } from '../../types/shardStore';
import { scanRecords } from './scanRecords';

/**
 * Scans a shard tail from file offset `start` to `size` in reads of
 * `SCAN_LIMITS.windowBytes`, to the records one read of the whole tail gives, and
 * stops at the first read whose checksum work runs out (card `cs-6`). A damaged
 * stretch that spans reads may be counted once per read.
 * @param readAt - Reads into `buffer` from a file offset; returns the bytes read.
 * @param salt - The shard's salt, from its header.
 * @returns The records in order, where to resume, and the records passed over.
 */
export function scanShardTail(
  readAt: (buffer: Buffer, position: number) => number,
  salt: Uint8Array,
  start: number,
  size: number,
): ScanOutcome {
  const entries: ScannedEntry[] = [];
  let corrupt = 0;
  let at = start;
  for (;;) {
    const buffer = Buffer.alloc(Math.min(SCAN_LIMITS.windowBytes, size - at));
    const read = readAt(buffer, at);
    const final = read < buffer.length || at + read >= size;
    const scan = scanRecords(buffer.subarray(0, read), salt, at, final);
    for (const entry of scan.entries) {
      entries.push(entry);
    }
    corrupt += scan.corrupt;
    if (final || scan.exhausted) {
      return { entries, scannedTo: scan.scannedTo, corrupt };
    }
    at = scan.scannedTo;
  }
}
