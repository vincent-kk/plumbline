import type { MadeUpCommit } from './madeUpRepository';

/** From which side a commit is reached; both are 3. */
const SIDE = 1;
const BASE = 2;

/**
 * Finds what a branch adds to its base. It goes down the rows from the newer of both and ends as soon as
 * nothing is left that only the branch leads to, since a repository has thousands of branches that were
 * merged and each of them is short.
 * @param commits - The newest first, each above its parents.
 * @param rowOf - The rows of the commits by their ids.
 * @returns The rows that only `side` leads to, the newest first.
 */
export function broughtIn(
  commits: readonly MadeUpCommit[],
  rowOf: ReadonlyMap<string, number>,
  side: string,
  base: string,
): readonly number[] {
  const from = new Map<number, number>();
  /** How many rows further down only the branch leads to as yet. */
  let left = 0;
  const reach = (id: string, by: number) => {
    const row = rowOf.get(id);
    if (row === undefined) {
      return;
    }
    const before = from.get(row) ?? 0;
    const after = before | by;
    from.set(row, after);
    left += Number(after === SIDE) - Number(before === SIDE);
  };
  reach(side, SIDE);
  reach(base, BASE);
  const found: number[] = [];
  for (let row = Math.min(...from.keys()); left > 0; row++) {
    const by = from.get(row);
    if (by !== undefined) {
      commits[row]?.parents.forEach((parent) => reach(parent, by));
      if (by === SIDE) {
        found.push(row);
        left -= 1;
      }
    }
  }
  return found;
}
