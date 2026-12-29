import type { Sha } from '@plumbline/tools/git';
import { ROW_FLAG } from '../../constants/rowFlag';
import type { GraphSelection } from '../../types/graphRows';
import type { RowSource } from '../../types/rowSource';

/**
 * Creates what makes a row of each line of `rev-list --parents`.
 * @param cut - The commits at which a shallow clone ends.
 * @returns A function that gives the row, or `undefined` for a commit git keeps inside a stash.
 */
export function createRowReader(
  { stashes, firstParentOnly }: GraphSelection,
  cut: ReadonlySet<Sha>,
): (line: string) => RowSource | undefined {
  const stashed = new Set(stashes);
  const inside = new Set<Sha>();
  return (line) => {
    const [commit = '', ...parents] = line.split(' ');
    if (inside.has(commit)) {
      return undefined;
    }
    const isStash = stashed.has(commit);
    if (isStash) {
      // Its index and its untracked files, whose rows come later.
      parents.slice(1).forEach((parent) => inside.add(parent));
    }
    const flags =
      (isStash ? ROW_FLAG.stash : parents.length > 1 ? ROW_FLAG.merge : 0) +
      (cut.has(commit) ? ROW_FLAG.parentsMissing : 0);
    const shown = isStash || firstParentOnly ? parents.slice(0, 1) : parents;
    return { commit, parents: shown, flags };
  };
}
