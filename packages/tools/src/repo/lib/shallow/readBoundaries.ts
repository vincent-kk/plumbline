import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { GIT_BOUNDARY_FILE } from '../../constants/gitFileNames';
import type { RepoWorktree } from '../../types/repoWorktree';

/**
 * Reads the files that say where the history of a repository ends or goes on elsewhere.
 * @returns A text that is another one when git tells another history for the same commits; empty for a usual repository.
 */
export async function readBoundaries({
  commonDir,
}: RepoWorktree): Promise<string> {
  const texts = await Promise.all(
    Object.values(GIT_BOUNDARY_FILE).map((name) =>
      fs.readFile(path.join(commonDir, name), 'latin1').catch(() => ''),
    ),
  );
  return texts.every((text) => text === '') ? '' : texts.join('\0');
}
