import { SHARD_FORMAT } from '../../constants/shardFormat';

/** The 16-byte header of a new version 1 shard with `salt` (8 random bytes). */
export function encodeShardHeader(salt: Uint8Array): Buffer {
  const header = Buffer.alloc(SHARD_FORMAT.shardHeaderBytes);
  SHARD_FORMAT.shardMagic.copy(header, 0);
  header.writeUInt16LE(SHARD_FORMAT.version, 4);
  Buffer.from(salt).copy(header, 8, 0, 8);
  return header;
}
