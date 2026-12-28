import * as zlib from 'node:zlib';
import { SHARD_FORMAT } from '../../constants/shardFormat';
import type { ScannedEntry } from '../../types/shardStore';

const {
  indexMagic,
  version,
  indexHeaderBytes,
  indexBodyHeaderBytes,
  indexEntryBytes,
} = SHARD_FORMAT;

/**
 * Decodes an index file and checks it whole: magic, version, reserved bytes, body
 * length, CRC, entry count, and each entry's range (card `cs-6`).
 * @returns The shard's salt, the covered bytes and the entries, or `undefined` when any
 *   check fails.
 */
export function decodeShardIndex(
  bytes: Uint8Array,
): { salt: Buffer; coveredBytes: number; entries: ScannedEntry[] } | undefined {
  const file = Buffer.from(bytes);
  if (
    file.length < indexHeaderBytes + indexBodyHeaderBytes ||
    !file.subarray(0, 4).equals(indexMagic)
  ) {
    return undefined;
  }
  const body = file.subarray(indexHeaderBytes);
  const count = body.readUInt32LE(12);
  if (
    file.readUInt16LE(4) !== version ||
    file.readUInt16LE(6) !== 0 ||
    file.readUInt32LE(8) !== body.length ||
    file.readUInt32LE(12) !== zlib.crc32(body) ||
    body.length !== indexBodyHeaderBytes + count * indexEntryBytes
  ) {
    return undefined;
  }
  const entries = Array.from({ length: count }, (_, i) => {
    const at = indexBodyHeaderBytes + i * indexEntryBytes;
    return {
      slot: body.subarray(at, at + 16).toString('hex'),
      offset: body.readUInt32LE(at + 16),
      length: body.readUInt32LE(at + 20),
    };
  });
  const coveredBytes = body.readUInt32LE(8);
  if (!entries.every((entry) => fitsShard(entry, coveredBytes))) {
    return undefined;
  }
  return { salt: Buffer.from(body.subarray(0, 8)), coveredBytes, entries };
}

/** Whether an entry's record lies past the shard header, within the covered bytes and the value limit. */
function fitsShard(entry: ScannedEntry, coveredBytes: number): boolean {
  const { slotBytes, maxValueBytes, shardHeaderBytes, recordHeaderBytes } =
    SHARD_FORMAT;
  return (
    entry.length >= slotBytes &&
    entry.length <= maxValueBytes + slotBytes &&
    entry.offset >= shardHeaderBytes &&
    entry.offset + recordHeaderBytes + entry.length <= coveredBytes
  );
}
