import { SHARD_FORMAT } from '../../constants/shardFormat';

/**
 * Reads a shard header.
 * @param bytes - At least the first 16 bytes of the shard.
 * @returns Its version, which the caller compares, and its salt; `undefined` when the
 *   bytes are short or the magic is not `PLSH`.
 */
export function decodeShardHeader(
  bytes: Uint8Array,
): { version: number; salt: Buffer } | undefined {
  const header = Buffer.from(bytes);
  if (
    header.length < SHARD_FORMAT.shardHeaderBytes ||
    !header.subarray(0, 4).equals(SHARD_FORMAT.shardMagic)
  ) {
    return undefined;
  }
  return {
    version: header.readUInt16LE(4),
    salt: Buffer.from(header.subarray(8, 16)),
  };
}
