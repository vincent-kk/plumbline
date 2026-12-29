import type { Place } from '../operations/planRows';

/**
 * Finds where the picked commits go when they move by one place on their branch.
 * @param own - The rows of the commits that can be moved, from the top.
 * @param rows - The picked ones, from the top.
 * @param by - 1 for down, toward the older ones.
 * @returns Nothing at an end of what can be moved, and when others lie between the picked ones.
 */
export function moveByOne(
  own: readonly number[],
  rows: readonly number[],
  by: 1 | -1,
): Place | undefined {
  const first = own.indexOf(rows[0] ?? -1);
  if (rows.some((row, at) => own[first + at] !== row)) {
    return undefined;
  }
  const edge = own.indexOf((by > 0 ? rows.at(-1) : rows[0]) ?? -1);
  const row = edge < 0 ? undefined : own[edge + by];
  return row === undefined
    ? undefined
    : { how: by > 0 ? 'below' : 'above', row };
}
