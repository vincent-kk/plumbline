import type { GitRunner, Sha, Worktree } from '#core/tools/git';
import type { HeadMove } from '../../types/headMove';
import { isOnFirstParentChain } from './isOnFirstParentChain';
import { listChangedPaths } from './listChangedPaths';

/**
 * Removes from `commits` what a `HEAD` move from `from` to `to` may have made wrong
 * (card `km-2`): only the listed paths when `from` is on the first-parent chain of
 * `to`; every entry otherwise, when `from` is unknown, or when a git call fails.
 * Mutating `commits` is this function's purpose.
 * @param commits - Last changing commits by hexadecimal path key.
 */
export async function forgetForMove(
  runner: GitRunner,
  wt: Worktree,
  commits: Map<string, Sha>,
  {
    from,
    to,
  }: Omit<HeadMove, 'from'> & { readonly from: HeadMove['from'] | undefined },
  signal?: AbortSignal,
): Promise<void> {
  if (from === undefined) {
    commits.clear();
    return;
  }
  const onChain = await isOnFirstParentChain(runner, wt, { from, to }, signal);
  const listed =
    onChain.ok && onChain.value
      ? await listChangedPaths(runner, wt, { from, to }, signal)
      : undefined;
  if (listed === undefined || !listed.ok) {
    commits.clear();
    return;
  }
  for (const key of listed.value) {
    commits.delete(key);
  }
}
