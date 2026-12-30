import {
  GIT_SUBCOMMAND,
  type GitError,
  type GitRunner,
  type Result,
  type Sha,
  type Worktree,
} from '@plumbline/tools/git';
import { isShallow } from './isShallow';

/** Lists only commits without parents, as a shallow clone shows the ones at its cut. */
const NO_PARENTS = '--max-parents=0';

/**
 * Tells whether a shallow clone lacks commits between the common commits and two others. git then
 * may have missed a newer common one, and says nothing.
 */
export async function isCut(
  runner: GitRunner,
  wt: Worktree,
  tips: readonly Sha[],
  common: readonly Sha[],
  signal?: AbortSignal,
): Promise<Result<boolean, GitError>> {
  const shallow = await isShallow(runner, wt, signal);
  if (!shallow.ok || !shallow.value) {
    return shallow;
  }
  const ends = await runner.run(
    wt,
    [
      GIT_SUBCOMMAND.revList,
      NO_PARENTS,
      ...tips,
      ...common.map((id) => `^${id}`),
    ],
    { background: true, signal },
  );
  return ends.ok ? { ok: true, value: ends.value.length > 0 } : ends;
}
