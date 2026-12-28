import * as fs from 'node:fs';
import * as path from 'node:path';
import { SHARD_FILE_KIND } from '../../constants/fileNames';
import { SCAN_LIMITS, SHARD_FORMAT } from '../../constants/shardFormat';
import type { ScanOutcome } from '../../types/shardStore';
import { readShardHeader } from '../files/readShardHeader';
import { shardFileName } from '../format/shardFileName';
import { scanShardTail } from './scanShardTail';

/**
 * Reads shard `sequence` from file offset `from` to its end and scans the bytes in
 * bounded windows. A shard of another version is not scanned, and neither is one
 * larger than `SCAN_LIMITS.maxShardBytes`, whose scan stops at its end (card `cs-6`).
 * @returns The header, the size and the scan, or `undefined` when the shard cannot be
 *   opened or read, or has no valid header.
 */
export function readShardTail(
  folder: string,
  sequence: number,
  from: number,
):
  | { version: number; salt: Buffer; size: number; scan: ScanOutcome }
  | undefined {
  let fd: number;
  try {
    fd = fs.openSync(
      path.join(folder, shardFileName(sequence, SHARD_FILE_KIND.shard)),
      'r',
    );
  } catch {
    return undefined;
  }
  try {
    const header = readShardHeader(fd);
    if (header === undefined) {
      return undefined;
    }
    const size = fs.fstatSync(fd).size;
    if (size > SCAN_LIMITS.maxShardBytes) {
      return {
        ...header,
        size,
        scan: { entries: [], scannedTo: size, corrupt: 0 },
      };
    }
    const start = Math.max(from, SHARD_FORMAT.shardHeaderBytes);
    if (header.version !== SHARD_FORMAT.version || start >= size) {
      return {
        ...header,
        size,
        scan: { entries: [], scannedTo: Math.min(start, size), corrupt: 0 },
      };
    }
    const readAt = (buffer: Buffer, position: number) =>
      fs.readSync(fd, buffer, 0, buffer.length, position);
    return {
      ...header,
      size,
      scan: scanShardTail(readAt, header.salt, start, size),
    };
  } catch {
    // One that cannot be read must not keep the others from being found.
    return undefined;
  } finally {
    fs.closeSync(fd);
  }
}
