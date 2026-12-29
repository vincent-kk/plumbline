import type {
  BranchesOnTop,
  BranchGroups,
  BranchRow,
} from '#vscode/features/graph/view/types/branchRow';

/**
 * Puts the lines of the branches into the order of the list: below the one that is checked out stands what was chosen when the list
 * opened, then the other local ones, then those of the remotes.
 * @param onTop - Stays the same while the list is open, so that no press and no news moves a line to another group.
 */
export function groupBranches(
  rows: readonly BranchRow[],
  onTop: BranchesOnTop,
): BranchGroups {
  const isFirst = ({ id }: BranchRow) => id === onTop.current;
  const isOnTop = (row: BranchRow) =>
    onTop.chosen.size > 0 && (isFirst(row) || onTop.chosen.has(row.id));
  const ordered = rows.toSorted(
    (one, other) => Number(isFirst(other)) - Number(isFirst(one)),
  );
  const others = ordered.filter((row) => !isOnTop(row));
  return {
    top: ordered.filter(isOnTop),
    local: others.filter(({ kind }) => kind !== 'remote'),
    remote: others.filter(({ kind }) => kind === 'remote'),
  };
}
