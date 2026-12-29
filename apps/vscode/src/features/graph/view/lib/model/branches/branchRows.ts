import type {
  BranchesTold,
  BranchRow,
} from '#vscode/features/graph/view/types/branchRow';
import { joinRemotes } from '../../labels/joinRemotes';

type Listed = BranchesTold['branches'][number];

/** How a remote branch is read; one in the folder of no remote has its name alone. */
const fullName = ({ name, remote = '' }: Listed) =>
  remote === '' ? name : `${remote}/${name}`;

/**
 * Makes the lines of the list, the local branches first. One of a remote stands in the line of the local branch that it is one with, as in
 * the names of the graph. Several can be: a new branch that was made from `origin/main` follows that at the same commit. Then it stands
 * with the one of its name, else with the first that follows it.
 */
export function branchRows({
  branches,
  current,
}: BranchesTold): readonly BranchRow[] {
  const remotes = branches.filter(({ remote }) => remote !== undefined);
  const remotesOf = joinRemotes(remotes);
  const found = branches
    .filter(({ remote }) => remote === undefined)
    .map((one) => ({
      ...{ one, same: remotesOf({ ...one, follows: one.upstream }) },
    }));
  /** The local branch in whose line each remote one stands. */
  const placeOf = new Map<string, string>();
  for (const { one, same } of found) {
    for (const { name, ref } of same) {
      if (name === one.name || !placeOf.has(ref)) {
        placeOf.set(ref, one.ref);
      }
    }
  }
  const local = found.map(({ one: { name, ref }, same: all }): BranchRow => {
    const same = all.filter((one) => placeOf.get(one.ref) === ref);
    return {
      ...{ id: ref, name, kind: ref === current ? 'current' : 'local' },
      refs: [ref, ...same.map((one) => one.ref)],
      joined: same.map((one) => ({
        ...{ remote: one.remote ?? '', name: fullName(one) },
      })),
    };
  });
  const alone = remotes
    .filter(({ ref }) => !placeOf.has(ref))
    .map((one): BranchRow => ({
      ...{ id: one.ref, refs: [one.ref], name: fullName(one) },
      ...{ joined: [], kind: 'remote' },
    }));
  return [...local, ...alone];
}
