import * as fs from 'node:fs';

/**
 * Reads what tells whether a file was written since: its times, its size and its number on the disk.
 * @param file - Its absolute path.
 * @returns A text that is another one after a write, or nothing when no such file can be read.
 */
export async function readFileMark(file: string): Promise<string | undefined> {
  const stat = await fs.promises
    .stat(file, { bigint: true })
    .catch(() => undefined);
  return stat && [stat.mtimeNs, stat.ctimeNs, stat.size, stat.ino].join(' ');
}
