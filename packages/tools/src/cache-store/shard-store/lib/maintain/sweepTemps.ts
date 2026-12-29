import * as fs from 'node:fs';
import * as path from 'node:path';
import { parseTempFileName } from '../files/parseTempFileName';
import type { HostIdentity } from '../files/readHostIdentity';
import { isTempStale } from './isTempStale';
import { removeFile } from './removeFile';

/**
 * Deletes the temporary files of `names` that {@link isTempStale} gives up; a name it
 * cannot read keeps only the 24 hour rule.
 * @returns How many were deleted.
 */
export function sweepTemps(
  folder: string,
  names: readonly string[],
  self: HostIdentity,
  now: number,
  isAlive: (pid: number) => boolean,
): number {
  let removed = 0;
  for (const name of names) {
    const file = path.join(folder, name);
    try {
      const ageMs = now - fs.statSync(file).mtimeMs;
      const owner = parseTempFileName(name) ?? { host: '', boot: '', pid: 0 };
      removed +=
        isTempStale({ ...owner, ageMs }, self, isAlive) && removeFile(file)
          ? 1
          : 0;
    } catch {
      // Gone already, or unreadable: the next pass sees it again.
    }
  }
  return removed;
}
