import type { GitError, GitRunner, Result, Worktree } from '#core/tools/git';
import { readFirstParentChain } from '#core/tools/repo';
import type { HeadMove } from '../../types/headMove';

/**
 * Tells whether `from` lies on the first-parent chain of `to` (card `km-2`).
 */
export async function isOnFirstParentChain(
  runner: GitRunner,
  wt: Worktree,
  { from, to }: HeadMove,
  signal?: AbortSignal,
): Promise<Result<boolean, GitError>> {
  const chain = await readFirstParentChain(runner, wt, to, signal);
  return chain.ok ? { ok: true, value: chain.value.has(from) } : chain;
}
