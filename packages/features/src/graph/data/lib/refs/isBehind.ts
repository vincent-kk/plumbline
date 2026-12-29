import {
  GIT_SUBCOMMAND,
  isNo,
  type GitRunner,
  type RunOptions,
  type Sha,
} from '@plumbline/tools/git';
import type { RepoWorktree } from '@plumbline/tools/repo';

/** Ids that one call names, which the longest command line of Windows still holds. */
const IDS_PER_CALL = 400;

/**
 * Tells whether one of some commits leads to another one, whatever the dates of the commits say. It walks the history
 * once for each group of `IDS_PER_CALL`.
 * @returns Nothing when git failed.
 */
export async function isBehind(
  runner: GitRunner,
  wt: RepoWorktree,
  commit: Sha,
  ends: readonly Sha[],
  options: RunOptions,
): Promise<boolean | undefined> {
  for (let at = 0; at < ends.length; at += IDS_PER_CALL) {
    const some = ends.slice(at, at + IDS_PER_CALL);
    const args = [GIT_SUBCOMMAND.mergeBase, commit, ...some];
    const base = await runner.run(wt, args, options);
    if (!base.ok && !isNo(base.error)) {
      return undefined;
    }
    // The best commit that it has in common with all of them together is itself when one of them has it.
    if (base.ok && Buffer.from(base.value).toString().trim() === commit) {
      return true;
    }
  }
  return false;
}
