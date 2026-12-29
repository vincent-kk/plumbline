import type { PullDiff } from '@plumbline/core/features/pull-request/diff';
import type { RepoWorktree } from '@plumbline/core/tools/repo';
import type { Comparison, Problem } from '../../types/review';
import type { ReviewDependencies } from '../../types/reviewDependencies';
import { KEPT } from '../../constants/kept';
import { keepLast } from '../keepLast';
import { attempt } from './attempt';
import { gitProblem } from './gitProblem';

/** Finds the files of all changes or of one commit; nothing once `signal` has ended. */
export type FindComparison = (
  worktree: RepoWorktree,
  diff: PullDiff,
  of: string,
  signal: AbortSignal,
) => Promise<Comparison | { readonly problem: Problem } | undefined>;

/** Creates it. The files of a commit never change, so git is asked once for each of the last ones. */
export function createCommitFiles({
  commitFiles,
}: Pick<ReviewDependencies, 'commitFiles'>): FindComparison {
  const known = new Map<string, Comparison>();
  return async (worktree, diff, of, signal) => {
    if (of === '') {
      return { of, base: diff.base, head: diff.facts.head, files: diff.files };
    }
    const key = JSON.stringify([worktree.gitDir, of]);
    const before = known.get(key);
    if (before !== undefined) {
      keepLast(known, key, before, KEPT.commits);
      return before;
    }
    const read = await attempt(() => commitFiles(worktree, of, signal));
    if (signal.aborted) {
      return undefined;
    }
    if (!read.ok) {
      return { problem: gitProblem(read.error) };
    }
    const { files, parent } = read.value;
    const found = { of, head: of, files, ...(parent && { base: parent }) };
    keepLast(known, key, found, KEPT.commits);
    return found;
  };
}
