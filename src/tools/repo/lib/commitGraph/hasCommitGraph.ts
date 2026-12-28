import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import type { RepoWorktree } from '../../types/repoWorktree';

/** The places of the one file, and of the list of several. */
const FILES = ['commit-graph', 'commit-graphs/commit-graph-chain'];

/**
 * Tells whether a repository has a commit-graph, which git needs to give the first commits of a long
 * history at once. One that has only a few of the commits counts too.
 */
export async function hasCommitGraph({
  commonDir,
}: Pick<RepoWorktree, 'commonDir'>): Promise<boolean> {
  const found = await Promise.all(
    FILES.map((name) =>
      fs.access(path.join(commonDir, 'objects', 'info', name)).then(
        () => true,
        () => false,
      ),
    ),
  );
  return found.includes(true);
}
