import * as fs from 'node:fs';
import {
  SHARD_FILE_KIND,
  TEMP_FILE_PREFIX,
  type ShardFileKind,
} from '../../constants/fileNames';
import { parseShardFileName } from '../format/parseShardFileName';

/** The store files of a folder. */
export interface FolderListing {
  /** Shard numbers, ascending. */
  readonly shards: number[];
  /** Numbers of the shards that have an index file, ascending. */
  readonly indexes: number[];
  /** Names of temporary files. */
  readonly temps: string[];
}

/**
 * Lists the store files of `folder`; other names are left out.
 * @returns Empty lists when the folder does not exist.
 */
export function listFolder(folder: string): FolderListing {
  let names: string[];
  try {
    names = fs.readdirSync(folder);
  } catch {
    names = [];
  }
  const parsed = names.map(parseShardFileName);
  const numbers = (kind: ShardFileKind) =>
    parsed
      .flatMap((p) => (p?.kind === kind ? [p.sequence] : []))
      .sort((a, b) => a - b);
  return {
    shards: numbers(SHARD_FILE_KIND.shard),
    indexes: numbers(SHARD_FILE_KIND.index),
    temps: names.filter((name) => name.startsWith(TEMP_FILE_PREFIX)),
  };
}
