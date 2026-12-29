import type { BranchesTold } from '#vscode/features/graph/view/types/branchRow';

/**
 * Gives the branches that are shown alone. One that is gone counts for nothing: with none left the graph is as without a choice.
 * @param onlyBranches - The whole names that were chosen.
 */
export function chosenBranches(
  onlyBranches: readonly string[],
  { branches }: BranchesTold,
): ReadonlySet<string> {
  const known = new Set(branches.map(({ ref }) => ref));
  return new Set(onlyBranches.filter((ref) => known.has(ref)));
}
