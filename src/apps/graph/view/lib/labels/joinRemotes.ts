/** A branch by where it leads to. */
interface Placed {
  readonly ref: string;
  readonly name: string;
  readonly commit: string;
}

/**
 * Finds the remote branches that are one with a local branch: they lead to the same commit, and the local one follows them or has
 * their name. The names in the graph and the list of branches both go by it.
 * @param remotes - All remote branches.
 * @returns Gives those of a local branch. `follows` is the whole name of what that one follows.
 */
export function joinRemotes<R extends Placed>(
  remotes: readonly R[],
): (
  local: Pick<Placed, 'commit' | 'name'> & {
    readonly follows: string | undefined;
  },
) => readonly R[] {
  // Looked through for each branch, they would take longer than the drawing where there are thousands.
  const remotesAt = Map.groupBy(remotes, ({ commit }) => commit);
  return ({ commit, follows, name }) =>
    (remotesAt.get(commit) ?? []).filter(
      (one) => one.ref === follows || one.name === name,
    );
}
