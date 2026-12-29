import * as fs from 'node:fs/promises';
import * as path from 'node:path';

/** What the system says when a part of a path is not there, or is a file. */
const MISSING: readonly unknown[] = ['ENOENT', 'ENOTDIR'];

/**
 * Says why a path cannot be a file with a history, as far as the disk tells. git is started in the folder of the file, so it cannot say
 * that this folder is missing.
 * @param file - The path as the user wrote it.
 * @param folder - The folder that it is named from.
 * @returns A sentence, or `undefined` when git has to be asked, also when the disk does not let itself be read.
 */
export async function explainNoFile(
  file: string,
  folder: string,
): Promise<string | undefined> {
  const whole = path.resolve(folder, file);
  try {
    // A link is a file for git, wherever it leads.
    return (await fs.lstat(whole)).isDirectory()
      ? `${file} is a folder; trace takes a file.`
      : undefined;
  } catch {
    const parent = await fs
      .stat(path.dirname(whole))
      .catch(({ code }: NodeJS.ErrnoException) => code);
    const isThere =
      typeof parent === 'object'
        ? parent.isDirectory()
        : !MISSING.includes(parent);
    return isThere ? undefined : `There is no folder ${path.dirname(file)}.`;
  }
}
