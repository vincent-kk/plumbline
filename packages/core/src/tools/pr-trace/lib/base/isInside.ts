import {
  GIT_ERROR,
  GIT_SUBCOMMAND,
  isNo,
  type GitError,
  type GitRunner,
  type Result,
  type Worktree,
} from '#core/tools/git';
import type { CommitInBase } from '../../types/commitInBase';

/** Makes `merge-base` tell by its exit code whether the first commit is in the second. */
const IS_ANCESTOR = '--is-ancestor';

/**
 * Tells whether a base contains a commit, whatever the commit times say, in one background
 * call. A base whose history git cannot read counts as one that does not (card `prt-5`).
 */
export async function isInside(
  runner: GitRunner,
  wt: Worktree,
  { commit, base }: CommitInBase,
  signal?: AbortSignal,
): Promise<Result<boolean, GitError>> {
  const asked = await runner.run(
    wt,
    [GIT_SUBCOMMAND.mergeBase, IS_ANCESTOR, commit, base],
    { background: true, signal },
  );
  if (asked.ok) {
    return { ok: true, value: true };
  }
  const { error } = asked;
  return isNo(error) || error.kind === GIT_ERROR.fatal
    ? { ok: true, value: false }
    : asked;
}
