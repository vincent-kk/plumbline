import type {
  GitError,
  GitRunner,
  Result,
  Sha,
  Worktree,
} from '@plumbline/tools/git';
import type { PullBase } from '../../types/pullBase';
import { mergeBase } from './mergeBase';
import { readParents } from './readParents';

/**
 * Finds what a merged pull request is compared with, from the commit that merged it.
 * @param merge - The merge commit, the squash, or the last commit of a rebase.
 * @param head - The head of the pull request.
 * @returns The commit, which is `head` itself when `merge` was pushed on top of it.
 */
export async function findMergedBase(
  runner: GitRunner,
  wt: Worktree,
  merge: Sha,
  head: Sha,
  signal?: AbortSignal,
): Promise<Result<PullBase | undefined, GitError>> {
  const parents = await readParents(runner, wt, merge, signal);
  if (!parents.ok) {
    return parents;
  }
  const [first, second] = parents.value;
  const isMerge = parents.value.includes(head);
  const side = first === head ? second : first;
  return mergeBase(runner, wt, (isMerge && side) || merge, head, signal);
}
