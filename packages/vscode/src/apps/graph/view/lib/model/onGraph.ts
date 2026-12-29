import type { AskedGroup } from '../../types/asked';

/** What names commits in what the page asks with; the rest goes along as it is. */
interface AnyAsked {
  readonly commit?: string;
  readonly groups?: readonly AskedGroup[];
}

/**
 * Finds the commits that the page asks about in a graph, just before it asks. Both the row and the id go
 * to the host, which compares them.
 * @param rowOf - Gives the row of a commit in that graph.
 * @returns Nothing when one of them is not in it.
 */
export function onGraph(
  asked: object,
  rowOf: (id: string) => number | undefined,
): object | undefined {
  const { commit, groups }: AnyAsked = asked;
  // What only the page needs, and what is put in another way below, does not go along.
  const rest = Object.entries(asked).filter(
    ([field]) => !['between', 'commit', 'groups', 'namesake'].includes(field),
  );
  const place = (id: string) => {
    const row = rowOf(id);
    return row === undefined ? [] : [{ row, commit: id }];
  };
  const [one] = commit === undefined ? [] : place(commit);
  const placed = groups?.map((group) => ({
    ...group,
    commits: group.commits.flatMap(place),
  }));
  const isWhole =
    (commit === undefined) === (one === undefined) &&
    (placed ?? []).every(
      ({ commits }, at) => commits.length === groups?.[at]?.commits.length,
    );
  return isWhole
    ? {
        ...Object.fromEntries(rest),
        ...one,
        ...(placed && { groups: placed }),
      }
    : undefined;
}
