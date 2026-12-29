import type {
  BranchesOnTop,
  BranchRow,
} from '#vscode/features/graph/view/types/branchRow';
import { isChosen } from './isChosen';

/** Tells what stands on top of the list from now on, when it opens: the branch that is checked out, and what is chosen. */
export function branchesOnTop(
  rows: readonly BranchRow[],
  chosen: ReadonlySet<string>,
): BranchesOnTop {
  const others = rows.filter(
    (row) => row.kind !== 'current' && isChosen(row, chosen),
  );
  return {
    current: rows.find(({ kind }) => kind === 'current')?.id,
    chosen: new Set(others.map(({ id }) => id)),
  };
}
