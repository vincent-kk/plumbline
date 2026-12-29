import {
  GIT_OPTION,
  GIT_SUBCOMMAND,
  type GitError,
  type GitRunner,
  type Result,
  type Sha,
  type Worktree,
} from '#core/tools/git';
import { IGNORE_BROKEN_REFERENCES } from '../../constants/references';

/** Makes `rev-list` leave out what the revisions after it reach. */
const NOT = '--not';

/**
 * Tells which commits a revision does not seem to contain, in one quick background call.
 * A commit it leaves out is contained. One it lists may be contained all the same: git
 * walks by commit time and stops early, so a clock that ran ahead misleads it.
 * @param commits - Full ids of commits the repository has.
 * @param revision - A commit id, or an option of `rev-list` that names references.
 * @returns The commits that seem outside it, in the order given.
 */
export async function listOutside(
  runner: GitRunner,
  wt: Worktree,
  commits: readonly Sha[],
  revision: string,
  signal?: AbortSignal,
): Promise<Result<readonly Sha[], GitError>> {
  const listed = await runner.run(
    wt,
    [
      GIT_SUBCOMMAND.revList,
      // In this order an asked id that is unknown fails, and a broken reference does not.
      GIT_OPTION.stdin,
      IGNORE_BROKEN_REFERENCES,
      NOT,
      revision,
    ],
    {
      stdin: Buffer.from(`${commits.join('\n')}\n`),
      background: true,
      signal,
    },
  );
  if (!listed.ok) {
    return listed;
  }
  const outside = new Set(Buffer.from(listed.value).toString().split('\n'));
  return { ok: true, value: commits.filter((commit) => outside.has(commit)) };
}
