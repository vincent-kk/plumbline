import {
  GIT_OPTION,
  GIT_SUBCOMMAND,
  type GitError,
  type GitRunner,
  type Result,
  type Sha,
  type Worktree,
} from '#core/tools/git';

/**
 * Lists the first-parent chain of a commit in one background call.
 * @param base - The commit the chain starts at; it is on its own chain.
 */
export async function readFirstParentChain(
  runner: GitRunner,
  wt: Worktree,
  base: Sha,
  signal?: AbortSignal,
): Promise<Result<ReadonlySet<Sha>, GitError>> {
  const output = await runner.run(
    wt,
    [GIT_SUBCOMMAND.revList, GIT_OPTION.firstParent, base],
    { background: true, signal },
  );
  return output.ok
    ? {
        ok: true,
        value: new Set(Buffer.from(output.value).toString().trim().split('\n')),
      }
    : output;
}
