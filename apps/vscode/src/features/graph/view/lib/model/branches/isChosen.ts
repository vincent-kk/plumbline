import type { BranchRow } from '#vscode/features/graph/view/types/branchRow';

/** Tells whether a line is chosen: one with two branches is when either of them is, as after they have met. */
export const isChosen = (
  { refs }: Pick<BranchRow, 'refs'>,
  chosen: ReadonlySet<string>,
): boolean => refs.some((ref) => chosen.has(ref));
