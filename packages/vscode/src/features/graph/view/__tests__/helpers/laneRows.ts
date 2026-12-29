import type { LaneInput } from '../../types/lanes';

/** Commits as their number and the numbers of their parents, newest first. */
export type Commits = readonly (readonly [
  commit: number,
  parents: readonly number[],
])[];

/** Puts commits in the form the placement takes. */
export function laneRows(commits: Commits): LaneInput {
  let start = 0;
  return {
    commits: Uint32Array.from(commits, ([commit]) => commit),
    parents: Uint32Array.from(commits.flatMap(([, parents]) => parents)),
    parentStarts: Uint32Array.from([
      0,
      ...commits.map(([, { length }]) => (start += length)),
    ]),
  };
}
