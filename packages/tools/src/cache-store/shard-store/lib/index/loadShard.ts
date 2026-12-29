import * as fs from 'node:fs';
import * as path from 'node:path';
import { SHARD_FILE_KIND } from '../../constants/fileNames';
import { SHARD_FORMAT } from '../../constants/shardFormat';
import type { ScannedEntry, ShardState } from '../../types/shardStore';
import { shardFileName } from '../format/shardFileName';
import { readShardTail } from '../scan/readShardTail';
import { decodeShardIndex } from './decodeShardIndex';

/** The index file of `sequence`, when it decodes. */
const readIndexFile = (folder: string, sequence: number) => {
  try {
    return decodeShardIndex(
      fs.readFileSync(
        path.join(folder, shardFileName(sequence, SHARD_FILE_KIND.index)),
      ),
    );
  } catch {
    return undefined;
  }
};

/**
 * Loads the records of one shard: from its index file when `useIndexFile` is set and
 * the file matches the shard's salt and size, plus a scan past the covered bytes;
 * otherwise by scanning the whole shard.
 * @returns The shard's state, its records in an order where a later one of a slot
 *   wins, and whether the index file was used; `undefined` when the shard cannot be read.
 */
export function loadShard(
  folder: string,
  sequence: number,
  useIndexFile: boolean,
):
  | (ShardState & { entries: ScannedEntry[]; fromIndexFile: boolean })
  | undefined {
  const file = useIndexFile ? readIndexFile(folder, sequence) : undefined;
  const tail = readShardTail(
    folder,
    sequence,
    file?.coveredBytes ?? SHARD_FORMAT.shardHeaderBytes,
  );
  if (tail === undefined) {
    return undefined;
  }
  const state = {
    version: tail.version,
    salt: tail.salt,
    scannedTo: tail.scan.scannedTo,
  };
  if (
    file !== undefined &&
    file.salt.equals(tail.salt) &&
    file.coveredBytes <= tail.size
  ) {
    return {
      ...state,
      entries: [...file.entries, ...tail.scan.entries],
      fromIndexFile: true,
    };
  }
  if (file === undefined) {
    return { ...state, entries: tail.scan.entries, fromIndexFile: false };
  }
  return loadShard(folder, sequence, false);
}
