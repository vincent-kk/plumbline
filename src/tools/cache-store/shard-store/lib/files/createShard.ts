import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { SHARD_FILE_KIND } from '../../constants/fileNames';
import { errorCode } from './errorCode';
import { encodeShardHeader } from '../format/encodeShardHeader';
import { shardFileName } from '../format/shardFileName';

/**
 * Creates shard `sequence` whole (card `cs-4`): a header with a new salt goes into the
 * temporary file `temp`, which is then hard-linked to the shard's name, so a shard that
 * exists always has its complete header and only one of two racing writers creates it.
 * The temporary file is left for the caller to delete.
 * @returns `true` when this call created the shard, `false` when it already existed,
 *   and the error code when the link failed for another reason, as on a file system
 *   without hard links. Throws when the temporary file cannot be written.
 */
export function createShard(
  folder: string,
  sequence: number,
  temp: string,
): boolean | { readonly linkError: string } {
  const tempPath = path.join(folder, temp);
  fs.writeFileSync(tempPath, encodeShardHeader(crypto.randomBytes(8)), {
    flag: 'wx',
    mode: 0o600,
  });
  try {
    fs.linkSync(
      tempPath,
      path.join(folder, shardFileName(sequence, SHARD_FILE_KIND.shard)),
    );
    return true;
  } catch (error) {
    const code = errorCode(error);
    return code === 'EEXIST' ? false : { linkError: code };
  }
}
