import { FIRST_PIECE_ROWS, ROWS_AROUND_HEAD } from '../../constants/pieces';

/**
 * Tells which rows a page may show when it is opened, whatever its height: the first ones, or those around `HEAD` when it
 * lies below them.
 * @param headRow - Missing when `HEAD` is in no row.
 * @returns The first row and the one after the last, which the graph may not have.
 */
export const firstSeenRows = (
  headRow: number | undefined,
): readonly [number, number] => {
  const end = (headRow ?? 0) + ROWS_AROUND_HEAD;
  return headRow === undefined || end <= FIRST_PIECE_ROWS
    ? [0, FIRST_PIECE_ROWS]
    : [Math.max(0, headRow - ROWS_AROUND_HEAD), end];
};
