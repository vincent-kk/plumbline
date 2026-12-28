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
 * Encodes the index file of a shard with `salt`: the newest of `entries` per slot, in
 * slot order, behind a header that carries the body's length and CRC.
 * @param entries - Records in file order, as a scan gives them.
 * @param coveredBytes - Where the scan stopped; a load scans the shard past it.
 */
export function encodeShardIndex(
  salt: Uint8Array,
  coveredBytes: number,
  entries: readonly ScannedEntry[],
): Buffer {
  const newest = new Map(entries.map((entry) => [entry.slot, entry]));
  const sorted = [...newest.values()].sort((a, b) =>
    a.slot < b.slot ? -1 : a.slot > b.slot ? 1 : 0,
  );
  const body = Buffer.alloc(
    indexBodyHeaderBytes + sorted.length * indexEntryBytes,
  );
  Buffer.from(salt).copy(body, 0, 0, 8);
  body.writeUInt32LE(coveredBytes, 8);
  body.writeUInt32LE(sorted.length, 12);
  sorted.forEach((entry, i) => {
    const at = indexBodyHeaderBytes + i * indexEntryBytes;
    Buffer.from(entry.slot, 'hex').copy(body, at);
    body.writeUInt32LE(entry.offset, at + 16);
    body.writeUInt32LE(entry.length, at + 20);
  });
  const header = Buffer.alloc(indexHeaderBytes);
  indexMagic.copy(header, 0);
  header.writeUInt16LE(version, 4);
  header.writeUInt32LE(body.length, 8);
  header.writeUInt32LE(zlib.crc32(body), 12);
  return Buffer.concat([header, body]);
}
