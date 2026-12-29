import {
  ROW_HEIGHT,
  ROWS_BESIDE,
} from '#vscode/features/pull-request/view/constants/sizes';
import type { RowRange } from '#vscode/features/pull-request/view/types/listed';

/** What of a list is in sight, in pixels. */
export interface Sight {
  /** From the first row to the upper edge; below 0 when something stands above that row. */
  readonly top: number;
  readonly height: number;
}

/**
 * Tells which rows are to be drawn: those in sight and some beside them.
 * @param drawn - Those that are drawn now.
 * @returns `drawn` itself while enough of them are left on both sides.
 */
export function rowsInSight(
  { height, top }: Sight,
  count: number,
  drawn: RowRange,
): RowRange {
  const first = Math.floor(top / ROW_HEIGHT);
  const last = Math.ceil((top + height) / ROW_HEIGHT);
  const within = (row: number) => Math.min(count, Math.max(0, row));
  const around = (rows: number): RowRange => ({
    from: within(first - rows),
    to: within(last + rows),
  });
  const needed = around(ROWS_BESIDE / 3);
  return drawn.to > drawn.from &&
    needed.from >= drawn.from &&
    needed.to <= drawn.to
    ? drawn
    : around(ROWS_BESIDE);
}
