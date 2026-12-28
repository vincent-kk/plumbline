/**
 * Finds which of the found rows is meant.
 * @param rows - From the top.
 * @param from - The picked row; missing when none is.
 * @param by - 0 for the first one at or below it, else how many further; the ends meet.
 * @returns Its place in `rows`, or nothing when nothing was found.
 */
export function findPlace(
  rows: ArrayLike<number>,
  from = 0,
  by: 0 | 1 | -1 = 0,
): number | undefined {
  const all = Array.from(rows);
  if (all.length === 0) {
    return undefined;
  }
  const at = all.findIndex((row) => row >= from);
  if (at < 0) {
    return by < 0 ? all.length - 1 : 0;
  }
  const isOnOne = all[at] === from;
  const next = by > 0 && !isOnOne ? at : at + by;
  return (next + all.length) % all.length;
}
