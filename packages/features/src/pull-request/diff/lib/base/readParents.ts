import {
  GIT_ERROR,
  GIT_OPTION,
  GIT_SUBCOMMAND,
  type GitError,
  type GitRunner,
  type Result,
  type Sha,
  type Worktree,
} from '@plumbline/tools/git';

/** Makes `rev-list` print the parents after each commit. */
const PARENTS = '--parents';

/**
 * Reads the parents of a commit.
 * @returns Their ids in order; none for a commit that is not there or that a shallow clone
 *   cut off; or the failure of git itself.
 */
export async function readParents(
  runner: GitRunner,
  wt: Worktree,
  commit: Sha,
  signal?: AbortSignal,
): Promise<Result<readonly Sha[], GitError>> {
  const listed = await runner.run(
    wt,
    [GIT_SUBCOMMAND.revList, GIT_OPTION.noWalk, PARENTS, commit],
    { background: true, signal },
  );
  if (!listed.ok) {
    return listed.error.kind === GIT_ERROR.fatal
      ? { ok: true, value: [] }
      : listed;
  }
  const [, ...parents] = Buffer.from(listed.value).toString().trim().split(' ');
  return { ok: true, value: parents };
}
