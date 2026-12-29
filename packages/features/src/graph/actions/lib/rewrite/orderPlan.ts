import type {
  CommitGroup,
  RewritePlan,
} from '#features/graph/actions/types/rewritePlan';
import type { Sha } from '@plumbline/tools/git';
import { refuse } from '../engine/refuse';

/** A plan that was checked against the branch. */
export interface OrderedPlan {
  /** The groups that make new commits, the oldest first. */
  readonly groups: readonly CommitGroup[];
  /** The commits before them, which stay as they are. */
  readonly kept: number;
}

/**
 * Checks that a plan names the last commits of a branch, each once, and finds where it begins to
 * change something.
 * @param present - Those commits as they are now, the oldest first.
 */
export function orderPlan(
  { groups }: RewritePlan,
  present: readonly Sha[],
): OrderedPlan {
  const places = new Map(present.map((commit, at) => [commit, at]));
  const planned = groups.flatMap(({ commits }) => commits);
  const isWhole =
    planned.length === present.length &&
    new Set(planned).size === planned.length &&
    planned.every((commit) => places.has(commit)) &&
    groups.every(
      ({ commits }) =>
        commits.length > 0 &&
        commits.every(
          (commit, at) =>
            at === 0 ||
            (places.get(commit) ?? 0) >
              (places.get(commits[at - 1] ?? '') ?? 0),
        ),
    );
  if (!isWhole) {
    refuse('plan-not-whole');
  }
  const first = groups.findIndex(
    ({ commits }, at) => commits.length > 1 || commits[0] !== present[at],
  );
  return first === -1
    ? refuse('nothing-to-do')
    : { groups: groups.slice(first), kept: first };
}
