import * as fs from 'node:fs';
import { readShardHeader } from './readShardHeader';

/**
 * Opens an existing shard for appending and reads its header through the same
 * descriptor. It never creates the file: a shard deleted under an appender stays gone,
 * so no shard can exist without its complete header (card `cs-4`).
 * @returns The descriptor and the header, `undefined` for a short or foreign header; `undefined` altogether when the
 *   shard is gone; or the error of the system that keeps it from being opened or read.
 */
export function openShardForAppend(
  file: string,
):
  | { fd: number; header: { version: number; salt: Buffer } | undefined }
  | { error: unknown }
  | undefined {
  let fd: number;
  try {
    fd = fs.openSync(file, fs.constants.O_RDWR | fs.constants.O_APPEND);
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'ENOENT'
      ? undefined
      : { error };
  }
  try {
    return { fd, header: readShardHeader(fd) };
  } catch (error) {
    fs.closeSync(fd);
    return { error };
  }
}
