import { SHARD_FORMAT } from '../../constants/shardFormat';
import { recordCrc } from './recordCrc';

/**
 * Frames one record for a shard with `salt`: magic, payload length, CRC, then the
 * payload of `slot` and `value`.
 * @returns The bytes to append in one write.
 */
export function encodeRecord(
  salt: Uint8Array,
  slot: Uint8Array,
  value: Uint8Array,
): Buffer {
  const payload = Buffer.concat([slot, value]);
  const header = Buffer.alloc(SHARD_FORMAT.recordHeaderBytes);
  SHARD_FORMAT.recordMagic.copy(header, 0);
  header.writeUInt32LE(payload.length, 4);
  header.writeUInt32LE(recordCrc(salt, header.subarray(4, 8), payload), 8);
  return Buffer.concat([header, payload]);
}
