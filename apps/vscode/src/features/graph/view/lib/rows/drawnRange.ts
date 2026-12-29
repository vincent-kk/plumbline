import { ROWS_BESIDE } from '../../constants/sizes';
import type { Gap, ListView, RowRange } from '../../types/rowPlace';
import { rowAt } from './rowAt';

/**
 * Tells which rows are to be drawn: those in sight and some beside them.
 * @param drawn - Those that are drawn now.
 * @returns `drawn` itself while enough of them are left on both sides.
 */
export function drawnRange(
  { height, scrollTop }: ListView,
  count: number,
  drawn: RowRange,
  gap?: Gap,
): RowRange {
  const first = rowAt(scrollTop, gap);
  const last = rowAt(scrollTop + height, gap) + 1;
  const around = (rows: number): RowRange => ({
    from: Math.min(count, Math.max(0, first - rows)),
    to: Math.min(count, last + rows),
  });
  const needed = around(ROWS_BESIDE / 3);
  return drawn.to > drawn.from &&
    needed.from >= drawn.from &&
    needed.to <= drawn.to
    ? drawn
    : around(ROWS_BESIDE);
}
