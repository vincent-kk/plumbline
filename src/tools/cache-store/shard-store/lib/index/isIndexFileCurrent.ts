import * as fs from 'node:fs';
import * as path from 'node:path';
import { SHARD_FILE_KIND } from '../../constants/fileNames';
import { readShardHeader } from '../files/readShardHeader';
import { shardFileName } from '../format/shardFileName';
import { decodeShardIndex } from './decodeShardIndex';

/**
 * Whether shard `sequence` has an index file a load would use: one that decodes, with
 * the shard's salt and covered bytes no larger than the shard (card `cs-4`).
 * @returns `false` for a missing, damaged or mismatched index file, or a shard that
 *   cannot be read.
 */
export function isIndexFileCurrent(folder: string, sequence: number): boolean {
  let fd: number | undefined;
  try {
    const decoded = decodeShardIndex(
      fs.readFileSync(
        path.join(folder, shardFileName(sequence, SHARD_FILE_KIND.index)),
      ),
    );
    fd = fs.openSync(
      path.join(folder, shardFileName(sequence, SHARD_FILE_KIND.shard)),
      'r',
    );
    const header = readShardHeader(fd);
    return (
      decoded !== undefined &&
      header !== undefined &&
      decoded.salt.equals(header.salt) &&
      decoded.coveredBytes <= fs.fstatSync(fd).size
    );
  } catch {
    return false;
  } finally {
    if (fd !== undefined) {
      fs.closeSync(fd);
    }
  }
}
