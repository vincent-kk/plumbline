import * as fs from 'node:fs';
import * as path from 'node:path';

const PREFIX = 'plumbline-tests-';
const NAME = new RegExp(`^${PREFIX}(\\d+)-`);

/**
 * Makes the folder of a test run, and deletes those of runs that ended without doing so, such as
 * killed ones.
 * @param parent - The system's temporary folder.
 * @param pid - The process of this run, which the name tells to later runs.
 * @param isAlive - Whether a process still runs; a folder of one is left alone.
 */
export function makeTestFolder(
  parent: string,
  pid: number,
  isAlive: (pid: number) => boolean,
): string {
  for (const name of fs.readdirSync(parent)) {
    const owner = NAME.exec(name)?.[1];
    if (owner !== undefined && !isAlive(Number(owner))) {
      try {
        fs.rmSync(path.join(parent, name), { recursive: true, force: true });
      } catch {
        // In a folder all users share, another user's cannot be deleted.
      }
    }
  }
  return fs.mkdtempSync(path.join(parent, `${PREFIX}${pid}-`));
}
