import * as fs from 'node:fs';

/**
 * Reads when a file was last written, which is all that anybody knows of the time of a line that is not committed.
 * @param file - Its absolute path.
 * @returns Unix seconds, or nothing when no such file can be read.
 */
export async function readWriteTime(file: string): Promise<number | undefined> {
  const stat = await fs.promises.stat(file).catch(() => undefined);
  return stat && stat.mtimeMs / 1000;
}
