import type { RowPull } from '@apps/graph/view/types/row';
import type { MadeUpRepository } from './madeUpRepository';
import { broughtIn } from './broughtIn';

/** The pull request that a commit came in by, as GitHub answers for each. */
export interface ContainingPull extends RowPull {
  /** That of the commit it ended with, as long as its own is not known. */
  readonly knownAs: string;
}

/** The number that GitHub writes behind the title when it squashes one. */
const NUMBER = / \(#\d+\)$/;

/**
 * Finds the pull requests of all commits. The repository has each at one commit only: at the merge, or at
 * the end of an open one; the others that it brought in have the same one.
 */
export function pullsByCommit({
  commits,
  pulls,
  refs,
}: MadeUpRepository): ReadonlyMap<string, ContainingPull> {
  const found = new Map<string, ContainingPull>();
  const rowOf = new Map(commits.map(({ commit }, row) => [commit, row]));
  const main = refs.remoteBranches.find(({ name }) => name === 'main')?.commit;
  // The oldest first: what an earlier one brought in does not come in again by a later one.
  for (const { commit: end, parents, subject } of [...commits].reverse()) {
    const pull = pulls.get(end);
    if (pull === undefined) {
      continue;
    }
    const told = {
      ...pull,
      knownAs: pull.title ?? subject.replace(NUMBER, ''),
    };
    found.set(end, told);
    const [before = '', side] = parents;
    const isOpen = pull.state === 'open';
    if (side !== undefined || isOpen) {
      const ends = isOpen
        ? ([end, main ?? ''] as const)
        : ([side ?? '', before] as const);
      broughtIn(commits, rowOf, ...ends)
        .flatMap((row) => commits[row]?.commit ?? [])
        .filter((commit) => !found.has(commit))
        .forEach((commit) => found.set(commit, told));
    }
  }
  return found;
}
