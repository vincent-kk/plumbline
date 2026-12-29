import {
  GIT_OPTION,
  GIT_SUBCOMMAND,
  isNo,
  type GitRunner,
} from '@plumbline/core/tools/git';
import type { RepoWorktree } from '@plumbline/core/tools/repo';
import type { GoneBranches } from '../runs/learnGone';

/**
 * Tells whether a branch is one that its remote has no more. A name that leads elsewhere by now was fetched again, so it is
 * forgotten; the references that the page has can lack it, as when the user hides those of remotes.
 * @param known - Loses what holds no longer.
 * @param ref - The whole name here.
 */
export async function isStillGone(
  runner: Pick<GitRunner, 'run'>,
  wt: RepoWorktree,
  known: GoneBranches,
  ref: string,
  signal: AbortSignal,
): Promise<boolean> {
  const commit = known.get(ref);
  if (commit === undefined) {
    return false;
  }
  const { verify, verifyQuietly } = GIT_OPTION;
  const args = [GIT_SUBCOMMAND.revParse, verify, verifyQuietly, ref];
  const read = await runner.run(wt, args, { background: true, signal });
  const isSame = read.ok
    ? Buffer.from(read.value).toString().trim() === commit
    : !isNo(read.error);
  // Another run can have told something newer meanwhile.
  if (!isSame && known.get(ref) === commit) {
    known.delete(ref);
  }
  return isSame;
}
