import type { Sha } from '#core/tools/git';
import type { CommitInBase } from '../../types/commitInBase';
import type { DescendantGraph } from '../../types/localAnswer';
import type { MergeCommit } from '../../types/mergeCommit';

/** The oldest commit on the first-parent walk from `start` that descends from the commit. */
function oldestOnWalk(graph: DescendantGraph, start: Sha): Sha | undefined {
  let oldest: Sha | undefined;
  for (let at: Sha | undefined = start; at !== undefined && graph.has(at);) {
    oldest = at;
    at = graph.get(at)?.parents[0];
  }
  return oldest;
}

/**
 * Finds the merges that brought a commit into the base, from the one on the base's own
 * chain inwards: at each merge it goes down the parent on the commit's side.
 * @param graph - The commit's descendants up to the base.
 * @param pair - A commit that is not on the base's first-parent chain, and the base the
 *   graph was read for.
 * @returns The merges, outermost first; empty when the base does not contain the commit.
 */
export function findMerges(
  graph: DescendantGraph,
  { commit, base }: CommitInBase,
): readonly MergeCommit[] {
  const merges: MergeCommit[] = [];
  let merge = oldestOnWalk(graph, base);
  while (merge !== undefined) {
    const { parents = [], title = '' } = graph.get(merge) ?? {};
    if (parents[0] === commit) {
      break;
    }
    merges.push({ id: merge, title });
    const side = parents.slice(1).find((id) => id === commit || graph.has(id));
    merge = side === undefined ? undefined : oldestOnWalk(graph, side);
  }
  return merges;
}
