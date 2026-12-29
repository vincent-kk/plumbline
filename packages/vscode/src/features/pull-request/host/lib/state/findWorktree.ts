import type { RepoWorktree } from '@plumbline/core/tools/repo';
import type { Problem } from '../../types/review';
import type { ReviewDependencies } from '../../types/reviewDependencies';
import { attempt } from './attempt';
import { gitProblem } from './gitProblem';

/** Finds the worktree the user works in, or why there is none. */
export async function findWorktree({
  currentWorktree,
}: Pick<ReviewDependencies, 'currentWorktree'>): Promise<
  RepoWorktree | { readonly problem: Problem }
> {
  const found = await attempt(currentWorktree);
  if (!found.ok) {
    return { problem: gitProblem(found.error) };
  }
  return found.value ?? { problem: { kind: 'no-worktree' } };
}
