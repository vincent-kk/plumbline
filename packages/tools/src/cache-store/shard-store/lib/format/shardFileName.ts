import type { ShardFileKind } from '../../constants/fileNames';
import { SHARD_FORMAT } from '../../constants/shardFormat';

/** The file name of shard `sequence` or of its index file; names sort by number. */
export function shardFileName(sequence: number, kind: ShardFileKind): string {
  return `${String(sequence).padStart(SHARD_FORMAT.nameDigits, '0')}.${kind}`;
}
