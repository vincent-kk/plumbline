import { SHARD_FILE_KIND, type ShardFileKind } from '../../constants/fileNames';
import { SHARD_FORMAT } from '../../constants/shardFormat';

const NAME = new RegExp(
  `^(\\d{${SHARD_FORMAT.nameDigits}})\\.(${SHARD_FILE_KIND.shard}|${SHARD_FILE_KIND.index})$`,
);

/**
 * Reads a name that {@link shardFileName} wrote.
 * @returns The number and kind, or `undefined` for any other name, a temporary file's
 *   included, and for numbers above the last shard.
 */
export function parseShardFileName(
  name: string,
): { sequence: number; kind: ShardFileKind } | undefined {
  const match = NAME.exec(name);
  const sequence = Number(match?.[1]);
  const kind = match?.[2];
  return (kind === SHARD_FILE_KIND.shard || kind === SHARD_FILE_KIND.index) &&
    sequence <= SHARD_FORMAT.lastShard
    ? { sequence, kind }
    : undefined;
}
