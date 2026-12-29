import * as fs from 'node:fs';
import { SHARD_FORMAT } from '../../constants/shardFormat';
import { decodeShardHeader } from '../format/decodeShardHeader';

/**
 * Reads the header of an open shard file.
 * @param fd - A descriptor opened for reading.
 * @returns The version and salt, or `undefined` for a short or foreign header.
 */
export function readShardHeader(
  fd: number,
): { version: number; salt: Buffer } | undefined {
  const header = Buffer.alloc(SHARD_FORMAT.shardHeaderBytes);
  const read = fs.readSync(fd, header, 0, header.length, 0);
  return decodeShardHeader(header.subarray(0, read));
}
