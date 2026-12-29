import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import type { RepoWorktree } from '@plumbline/tools/repo';

const LOCK = '.lock';
/** The folders of references, one for each form in which git keeps them. */
const REFERENCES = ['refs', 'reftable'];

/** Gives the locks in a folder, or none when it cannot be read. */
const locksIn = (folder: string, recursive: boolean): Promise<string[]> =>
  fs.readdir(folder, { recursive, encoding: 'utf8' }).then(
    (names) =>
      names
        .filter((name) => name.endsWith(LOCK))
        .map((name) => path.join(folder, name)),
    () => [],
  );

/**
 * Finds the locks of git in a repository: of the index and of `HEAD`, of the settings and of each reference. git asks for none
 * of them by a command. Each keeps every later git from what it stands for, until somebody removes it.
 * @returns Their whole paths; one can belong to another git that is at work.
 */
export async function readLocks({
  commonDir,
  gitDir,
}: Pick<RepoWorktree, 'commonDir' | 'gitDir'>): Promise<readonly string[]> {
  const folders = [...new Set([gitDir, commonDir])];
  const found = await Promise.all(
    folders.flatMap((folder) => [
      locksIn(folder, false),
      ...REFERENCES.map((name) => locksIn(path.join(folder, name), true)),
    ]),
  );
  return found.flat().toSorted();
}
