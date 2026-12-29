import type { BranchRow } from '#vscode/features/graph/view/types/branchRow';
import { isChosen } from './isChosen';

/**
 * Chooses all branches of a line, or lets go of all of them.
 * @param row - Missing for the line that stands for all branches, which lets go of every other.
 * @param chosen - What was chosen before the press.
 * @returns What is chosen after it, in the order of the presses.
 */
export function pressBranch(
  row: Pick<BranchRow, 'refs'> | undefined,
  chosen: ReadonlySet<string>,
): readonly string[] {
  if (row === undefined) {
    return [];
  }
  const others = [...chosen].filter((ref) => !row.refs.includes(ref));
  return isChosen(row, chosen) ? others : [...others, ...row.refs];
}
