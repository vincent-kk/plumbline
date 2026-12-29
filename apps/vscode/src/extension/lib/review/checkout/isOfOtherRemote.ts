import { GIT_SUBCOMMAND, type GitRunner } from '@plumbline/core/tools/git';
import {
  followsOtherRemote,
  type RepoWorktree,
} from '@plumbline/core/tools/repo';

/**
 * Tells whether a local branch follows one of another remote, so that it only has the name of the one that is looked for.
 * @param branch - Its short name. One that does not exist follows none.
 */
export async function isOfOtherRemote(
  runner: GitRunner,
  wt: RepoWorktree,
  branch: string,
  remote: string,
): Promise<boolean> {
  const found = await runner.run(
    wt,
    [GIT_SUBCOMMAND.forEachRef, '--format=%(upstream)', `refs/heads/${branch}`],
    { background: true },
  );
  return (
    found.ok && followsOtherRemote(Buffer.from(found.value).toString(), remote)
  );
}
