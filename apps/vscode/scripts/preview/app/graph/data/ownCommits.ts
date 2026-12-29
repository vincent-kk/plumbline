import { LIMITS } from '#vscode/features/graph/host/constants/limits';
import type { MadeUpCommit, MadeUpRepository } from './madeUpRepository';

/**
 * Finds the commits of the current branch that can be made again, the newest first: those above the
 * first merge, or above where a shallow clone was cut.
 */
export function ownCommits({
  commits,
  refs: { head },
}: MadeUpRepository): readonly MadeUpCommit[] {
  if (head.kind !== 'branch') {
    return [];
  }
  const byId = new Map(commits.map((one) => [one.commit, one]));
  const own: MadeUpCommit[] = [];
  let next = byId.get(head.commit);
  while (
    next !== undefined &&
    next.parents.length < 2 &&
    next.isCut === undefined &&
    own.length < LIMITS.rowsNamedMax
  ) {
    own.push(next);
    next = byId.get(next.parents[0] ?? '');
  }
  return own;
}
