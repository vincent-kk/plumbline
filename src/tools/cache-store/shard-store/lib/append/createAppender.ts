import * as fs from 'node:fs';
import * as path from 'node:path';
import { FOLDER_MODE, SHARD_FILE_KIND } from '../../constants/fileNames';
import { SHARD_FORMAT } from '../../constants/shardFormat';
import type { ShardRoll } from '../../types/shardStore';
import { createShard } from '../files/createShard';
import { listFolder } from '../files/listFolder';
import { openShardForAppend } from '../files/openShardForAppend';
import { encodeRecord } from '../format/encodeRecord';
import { shardFileName } from '../format/shardFileName';

/** What an appender needs. */
export interface AppenderOptions {
  readonly folder: string;
  /** The shard size at which the next append rolls over. */
  readonly rollBytes: number;
  /** A new temporary file name for each shard it tries to create. */
  readonly tempName: () => string;
  /** Called for every shard creation it tries, won or lost. */
  readonly onRoll: (roll: ShardRoll) => void;
  /** Called with the error of the system that kept a record from the disk. */
  readonly onFailure?: (error: unknown) => void;
}

/** One process's writer of records. */
export interface Appender {
  /**
   * Appends one record with one `O_APPEND` write (card `cs-6`).
   * @returns The shard it went to, or `undefined` when nothing was written whole: a
   *   value above 4 MiB, a short write, numbering at its end, or any file error.
   */
  append(slot: Uint8Array, value: Uint8Array): { shard: number } | undefined;
  close(): void;
}

/** The open shard: its descriptor, number and salt, and whether it may be appended to. */
interface OpenShard {
  readonly fd: number;
  readonly shard: number;
  readonly salt: Buffer;
  readonly appendable: boolean;
}

/**
 * Creates an appender (card `cs-4`). Before each write it moves to a newer shard when
 * one exists, opens the newest again when its shard was deleted, and rolls over when
 * the shard has reached `rollBytes`, holds another format version or cannot be opened.
 */
export function createAppender({
  folder,
  rollBytes,
  tempName,
  onRoll,
  onFailure,
}: AppenderOptions): Appender {
  let current: OpenShard | undefined;
  /** One that was made here and could not be opened then. Another one would fare no better. */
  let barred: number | undefined;
  const close = () => {
    if (current !== undefined) {
      fs.closeSync(current.fd);
      current = undefined;
    }
  };
  /**
   * Opens `shard`, or `undefined` when it is gone; a gone shard is never made again here. One that the system keeps
   * closed only has its number, by which it is passed like one of another version.
   */
  const open = (
    shard: number,
  ): OpenShard | { readonly shard: number } | undefined => {
    close();
    const opened = openShardForAppend(
      path.join(folder, shardFileName(shard, SHARD_FILE_KIND.shard)),
    );
    if (opened === undefined) {
      return undefined;
    }
    if ('error' in opened) {
      onFailure?.(opened.error);
      return { shard };
    }
    const { fd, header } = opened;
    const appendable = header?.version === SHARD_FORMAT.version;
    current = { fd, shard, salt: header?.salt ?? Buffer.alloc(8), appendable };
    return current;
  };
  /** Creates `shard` unless another process did, and opens it; `undefined` when its hard link failed. */
  const openNew = (shard: number): ReturnType<typeof open> => {
    const temp = tempName();
    const made = createShard(folder, shard, temp);
    if (typeof made === 'object') {
      onRoll({ created: false, temp, linkError: made.linkError });
      return undefined;
    }
    onRoll({ created: made, temp });
    const opened = open(shard);
    if (made && opened !== undefined && !('fd' in opened)) {
      barred = shard;
    }
    return opened;
  };
  /**
   * The shard a record of `recordBytes` goes to, after any move or roll-over: the
   * newest shard when it holds only its header or the record keeps it within
   * `rollBytes` (card `cs-4`).
   */
  const target = (recordBytes: number): OpenShard | undefined => {
    let shard: ReturnType<typeof open> = current;
    if (
      current === undefined ||
      fs.fstatSync(current.fd).nlink === 0 ||
      fs.existsSync(
        path.join(
          folder,
          shardFileName(current.shard + 1, SHARD_FILE_KIND.shard),
        ),
      )
    ) {
      const newest = listFolder(folder).shards.at(-1);
      if (newest === undefined) {
        // The whole folder can be gone, as after a program that tidies up.
        fs.mkdirSync(folder, { recursive: true, mode: FOLDER_MODE });
      }
      shard = newest === undefined ? openNew(0) : open(newest);
    }
    for (let tries = 0; tries < 4 && shard !== undefined; tries++) {
      if ('fd' in shard && shard.appendable) {
        const size = fs.fstatSync(shard.fd).size;
        if (
          size <= SHARD_FORMAT.shardHeaderBytes ||
          size + recordBytes <= rollBytes
        ) {
          return shard;
        }
      } else if (shard.shard === barred) {
        return undefined;
      }
      const next = shard.shard + 1;
      if (next > SHARD_FORMAT.lastShard) {
        return undefined;
      }
      shard = openNew(next);
    }
    return undefined;
  };
  return {
    append: (slot, value) => {
      if (value.length > SHARD_FORMAT.maxValueBytes) {
        return undefined;
      }
      try {
        const shard = target(
          SHARD_FORMAT.recordHeaderBytes + slot.length + value.length,
        );
        if (shard === undefined) {
          return undefined;
        }
        const record = encodeRecord(shard.salt, slot, value);
        return fs.writeSync(shard.fd, record) === record.length
          ? { shard: shard.shard }
          : undefined;
      } catch (error) {
        onFailure?.(error);
        return undefined;
      }
    },
    close,
  };
}
