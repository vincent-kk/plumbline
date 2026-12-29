import type { CommitsOf } from '#core/tools/pr-trace/types/commitsOf';
import type { Reach } from '../../reach/createReach';

/**
 * Leaves out the commits that no remote-tracking reference contains. That one has a repository to ask does not tell it: it
 * can come from the user's request or from a stored pull request.
 * @returns The others; none of a worktree where git failed.
 */
export function findPushed(
  reach: Pick<Reach, 'outside'>,
  all: readonly CommitsOf[],
  signal: AbortSignal,
): Promise<readonly CommitsOf[]> {
  const pushedOf = async ({ commits, wt }: CommitsOf) => {
    const found = await reach.outside(wt, commits, undefined, signal);
    const outside = new Set(found.ok ? found.value : commits);
    return { wt, commits: commits.filter((one) => !outside.has(one)) };
  };
  return Promise.all(all.map(pushedOf));
}
