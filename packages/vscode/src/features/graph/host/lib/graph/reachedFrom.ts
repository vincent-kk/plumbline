import { ROW_FLAG } from '@plumbline/core/features/graph/data';
import type { Sha } from '@plumbline/core/tools/git';
import type { HeldGraph } from './createHeldGraph';

/**
 * Finds out which commits of a graph another graph will have, by the lines of the first one and so without git.
 * @param starts - The commits at which the other one begins.
 * @param commits - Some that have a row.
 * @param isFirstParentOnly - Whether the other one follows the first parent of each commit alone.
 * @returns Those of them that a start leads to, in their order. Nothing when the graph cannot tell: it has no row of a start,
 *   or lacks parents on the way, since it follows first parents only or was cut in a shallow clone.
 */
export function reachedFrom(
  { pieces, rowsOf }: HeldGraph,
  starts: readonly Sha[],
  commits: readonly Sha[],
  isFirstParentOnly: boolean,
): readonly Sha[] | undefined {
  const begins = new Set(rowsOf(starts).values());
  if (begins.size < new Set(starts).size) {
    return undefined;
  }
  const asked = rowsOf(commits);
  const last = Math.max(-1, ...asked.values());
  /** The numbers of the commits that a row above leads to: a parent has its row below those of its children. */
  const led = new Set<number>();
  const reached = new Set<number>();
  for (const piece of pieces) {
    const { flags, parents, parentStarts } = piece;
    const rows = piece.commits.subarray(
      0,
      Math.max(0, last + 1 - piece.firstRow),
    );
    for (const [at, commit] of rows.entries()) {
      const row = piece.firstRow + at;
      if (!led.has(commit) && !begins.has(row)) {
        continue;
      }
      reached.add(row);
      const all = parents.subarray(parentStarts[at], parentStarts[at + 1]);
      const has = (flag: number) => ((flags[at] ?? 0) & flag) !== 0;
      const isLeftOut = has(ROW_FLAG.merge) && all.length < 2;
      if (has(ROW_FLAG.parentsMissing) || (isLeftOut && !isFirstParentOnly)) {
        return undefined;
      }
      (isFirstParentOnly ? all.subarray(0, 1) : all).forEach((parent) =>
        led.add(parent),
      );
    }
  }
  return commits.filter((one) => reached.has(asked.get(one) ?? -1));
}
