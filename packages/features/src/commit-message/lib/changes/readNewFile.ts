import { constants } from 'node:fs';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { isWithin, systemKind } from '@plumbline/tools/platform';
import { MOST_FILE_BYTES } from '../../constants/limits';
import type { Change } from '../../types/change';
import { createKeeper } from './createKeeper';

/** How far git looks for a zero byte before it takes a file for text. */
const LOOKED_BYTES = 8_000;

/**
 * Reads an untracked file as git would show it once it is added. The index stays as it is.
 * @param root - The root of the worktree.
 * @param name - The path from there.
 * @param room - How many characters may still be kept; it is taken from.
 */
export async function readNewFile(
  root: string,
  name: string,
  room: { left: number },
): Promise<Change> {
  const change: Change = {
    ...{ path: name, status: 'added', lines: [], more: 0 },
  };
  let file: fs.FileHandle | undefined;
  try {
    // The file can have changed since git saw it. A link leads out of the repository, and Windows does not know the flag by which none is
    // opened: so what is opened also has to be what stood there itself. A pipe would make this wait.
    const place = path.join(root, name);
    const found = await fs.lstat(place, { bigint: true });
    // git for Windows goes through a folder that leads elsewhere as through any other.
    const real = await fs.realpath(place);
    const isInside = isWithin(await fs.realpath(root), real, systemKind());
    if (!found.isFile() || !isInside) {
      return { ...change, withheld: 'no-file' };
    }
    const how =
      constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK;
    file = await fs.open(place, how);
    const stat = await file.stat({ bigint: true });
    if (!stat.isFile() || stat.ino !== found.ino) {
      return { ...change, withheld: 'no-file' };
    }
    if (stat.size > MOST_FILE_BYTES) {
      return { ...change, withheld: 'large' };
    }
    const content = await file.readFile();
    if (content.subarray(0, LOOKED_BYTES).includes(0)) {
      return { ...change, withheld: 'binary' };
    }
    const lines = content.toString('utf8').split('\n');
    if (lines.at(-1) === '') {
      lines.pop();
    }
    const keeper = createKeeper(room);
    if (lines.length > 0) {
      keeper.take(`@@ -0,0 +1,${lines.length} @@`);
      lines.forEach((line) => keeper.take(`+${line}`));
    }
    const { isCut = false, lines: kept, more } = keeper;
    const counts = { additions: lines.length, deletions: 0 };
    return { ...change, ...counts, lines: kept, more, isCut };
  } catch {
    return { ...change, withheld: 'no-file' };
  } finally {
    await file?.close();
  }
}
