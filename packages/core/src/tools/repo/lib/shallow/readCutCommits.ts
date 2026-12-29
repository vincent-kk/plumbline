import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import type { Sha } from '#core/tools/git';
import { GIT_BOUNDARY_FILE } from '../../constants/gitFileNames';
import type { RepoWorktree } from '../../types/repoWorktree';

/**
 * Reads at which commits a shallow clone is cut off. git shows such a commit without its
 * parents, as if it were the first one.
 * @returns Their ids; none for a whole repository.
 */
export async function readCutCommits({
  commonDir,
}: RepoWorktree): Promise<ReadonlySet<Sha>> {
  const file = path.join(commonDir, GIT_BOUNDARY_FILE.shallow);
  const text = await fs.readFile(file, 'latin1').catch(() => '');
  return new Set(text.split('\n').filter((line) => line !== ''));
}
