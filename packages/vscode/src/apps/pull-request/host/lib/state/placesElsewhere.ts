import type { RepoWorktree } from '@plumbline/core/tools/repo';
import type { Place } from '../../types/review';
import type { ReviewDependencies } from '../../types/reviewDependencies';
import { findPlaces } from './findPlaces';

/**
 * Finds the repositories that the remotes of the other repositories of the window name. One that cannot be read is
 * left out, since the user asked for none of them.
 * @param worktrees - Those of the window; the first one of each repository stands for all of its worktrees.
 * @param listed - The worktree of the list, whose repository is left out.
 */
export async function placesElsewhere(
  deps: Pick<ReviewDependencies, 'readCandidates'>,
  worktrees: readonly RepoWorktree[],
  listed: RepoWorktree,
): Promise<readonly Place[]> {
  const folders = [listed, ...worktrees].map(({ commonDir }) => commonDir);
  const others = worktrees.filter(
    ({ commonDir }, at) => folders.indexOf(commonDir) === at + 1,
  );
  const found = await Promise.all(
    others.map((worktree) => findPlaces(deps, worktree, undefined)),
  );
  return found.flatMap(({ places }) => places);
}
