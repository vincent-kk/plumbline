import * as fs from 'node:fs';
import * as path from 'node:path';
import { SHARD_FILE_KIND } from '../../constants/fileNames';
import { SHARD_FORMAT } from '../../constants/shardFormat';
import { shardFileName } from '../format/shardFileName';
import { readShardTail } from '../scan/readShardTail';
import { encodeShardIndex } from './encodeShardIndex';

/**
 * Writes the index file of closed shard `sequence` (card `cs-4`): the shard is scanned
 * whole, the index goes into the temporary file `temp` and is renamed into place.
 * @returns Whether the file was written; `false` for a shard of another version, a
 *   missing shard, or any file error, the `ENOENT` of `rename` included (card `cs-6`).
 *   A failed rename leaves `temp` for maintenance.
 */
export function indexShard(
  folder: string,
  sequence: number,
  temp: string,
): boolean {
  const tail = readShardTail(folder, sequence, SHARD_FORMAT.shardHeaderBytes);
  if (tail === undefined || tail.version !== SHARD_FORMAT.version) {
    return false;
  }
  try {
    const tempPath = path.join(folder, temp);
    fs.writeFileSync(
      tempPath,
      encodeShardIndex(tail.salt, tail.scan.scannedTo, tail.scan.entries),
      {
        flag: 'wx',
        mode: 0o600,
      },
    );
    fs.renameSync(
      tempPath,
      path.join(folder, shardFileName(sequence, SHARD_FILE_KIND.index)),
    );
    return true;
  } catch {
    return false;
  }
}
