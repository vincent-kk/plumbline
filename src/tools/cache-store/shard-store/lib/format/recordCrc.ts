import * as zlib from 'node:zlib';
import { SHARD_FORMAT } from '../../constants/shardFormat';

/**
 * The CRC-32 of a record (card `cs-6`): over the shard's salt, the record magic, the
 * four length bytes and the payload, so a record copied into another shard fails.
 */
export function recordCrc(
  salt: Uint8Array,
  lengthBytes: Uint8Array,
  payload: Uint8Array,
): number {
  const head = zlib.crc32(SHARD_FORMAT.recordMagic, zlib.crc32(salt));
  return zlib.crc32(payload, zlib.crc32(lengthBytes, head));
}
