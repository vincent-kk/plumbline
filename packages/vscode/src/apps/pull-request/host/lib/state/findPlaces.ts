import { repositoryName } from '@plumbline/core/tools/github';
import type { RepoWorktree } from '@plumbline/core/tools/repo';
import type { Place, Problem } from '../../types/review';
import type { ReviewDependencies } from '../../types/reviewDependencies';
import { attempt } from './attempt';
import { gitProblem } from './gitProblem';

/** The repositories of a worktree's remotes, and the one to ask. */
export interface Places {
  readonly places: readonly Place[];
  /** Missing with a `problem`. */
  readonly place?: Place;
  readonly problem?: Problem;
}

/**
 * Finds the repository to ask for a worktree.
 * @param chosen - The name of the one the user chose; it counts while a remote names it.
 */
export async function findPlaces(
  { readCandidates }: Pick<ReviewDependencies, 'readCandidates'>,
  worktree: RepoWorktree,
  chosen: string | undefined,
): Promise<Places> {
  const read = await attempt(() => readCandidates(worktree));
  if (!read.ok) {
    return { places: [], problem: gitProblem(read.error) };
  }
  const { candidates, choice } = read.value;
  const places = candidates.map((candidate) => ({ worktree, ...candidate }));
  const named = (name: string | undefined) =>
    places.find(({ repository }) => repositoryName(repository) === name);
  const preferred =
    choice.kind === 'chosen'
      ? named(repositoryName(choice.repository))
      : undefined;
  const place = named(chosen) ?? preferred;
  if (place !== undefined || choice.kind === 'chosen') {
    return { places, ...(place && { place }) };
  }
  const { reason, host } = choice;
  return {
    places,
    problem:
      reason === 'no-github-remote'
        ? { kind: reason }
        : {
            kind: 'remote',
            circumstance: reason,
            ...(host !== undefined && { host }),
          },
  };
}
