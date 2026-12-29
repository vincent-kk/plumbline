import * as fs from 'node:fs';
import * as path from 'node:path';
import { SHARD_FILE_KIND } from '../../constants/fileNames';
import { shardFileName } from '../format/shardFileName';
import { readShardHeader } from '../files/readShardHeader';

/** Open read handles of shards, so a deleted shard stays readable to whoever had it open. */
export interface HandleCache {
  /**
   * Reads `length` bytes of shard `shard` at `offset`.
   * @returns The bytes, or `undefined` when the shard cannot be opened or ends sooner.
   */
  read(shard: number, offset: number, length: number): Buffer | undefined;
  /** The salt in the shard's header; `undefined` when it cannot be read. */
  salt(shard: number): Buffer | undefined;
  /** Closes the handle of `shard`, as when its file was replaced. */
  forget(shard: number): void;
  /** Closes every handle. */
  close(): void;
}

const LIMIT = 64;

/**
 * Creates a cache of at most 64 open shards of `folder`; the one used longest ago is
 * closed first. A handle opened before its shard was deleted keeps reading it.
 */
export function createHandleCache(folder: string): HandleCache {
  const open = new Map<number, { fd: number; salt: Buffer | undefined }>();
  const handle = (shard: number) => {
    const known = open.get(shard);
    if (known !== undefined) {
      open.delete(shard);
      open.set(shard, known);
      return known;
    }
    let fd: number;
    try {
      fd = fs.openSync(
        path.join(folder, shardFileName(shard, SHARD_FILE_KIND.shard)),
        'r',
      );
    } catch {
      return undefined;
    }
    const opened = { fd, salt: readShardHeader(fd)?.salt };
    open.set(shard, opened);
    for (const [oldest, { fd: stale }] of open) {
      if (open.size <= LIMIT) {
        break;
      }
      fs.closeSync(stale);
      open.delete(oldest);
    }
    return opened;
  };
  return {
    read: (shard, offset, length) => {
      const opened = handle(shard);
      if (opened === undefined) {
        return undefined;
      }
      const bytes = Buffer.alloc(length);
      return fs.readSync(opened.fd, bytes, 0, length, offset) === length
        ? bytes
        : undefined;
    },
    salt: (shard) => handle(shard)?.salt,
    forget: (shard) => {
      const known = open.get(shard);
      if (known !== undefined) {
        fs.closeSync(known.fd);
        open.delete(shard);
      }
    },
    close: () => {
      for (const { fd } of open.values()) {
        fs.closeSync(fd);
      }
      open.clear();
    },
  };
}
