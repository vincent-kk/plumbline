import { ROW_HEIGHT } from '../../constants/sizes';
import type { PlacedRows } from '../../types/placedRows';
import type { RowRange } from '../../types/rowPlace';
import { laneX } from '../rows/laneX';
import type { LaneInks } from './readLineColors';

/**
 * Draws the lines above each row of a range. The one from the uncommitted changes to `HEAD` is dashed and has their color.
 * @param width - That of the column; what lies beyond it is left out.
 * @param middleOf - Gives the middle of a row.
 */
export function drawSegments(
  pen: CanvasRenderingContext2D,
  rows: PlacedRows,
  { from, to }: RowRange,
  { changes, lines }: Pick<LaneInks, 'changes' | 'lines'>,
  width: number,
  middleOf: (row: number) => number,
): void {
  const { segments, segmentStarts } = rows.segments(from, to);
  const changesEnd = rows.offset === 1 ? (rows.headRow ?? Infinity) : -1;
  pen.lineWidth = 2;
  for (let row = from; row < to; row++) {
    const end = segmentStarts[row - from + 1] ?? 0;
    for (let at = segmentStarts[row - from] ?? 0; at < end; at++) {
      const [above = 0, here = 0, line = 0] = segments.subarray(at * 3);
      const [x0, x1] = [laneX(above), laneX(here)];
      if (Math.min(x0, x1) > width) {
        continue;
      }
      const y1 = middleOf(row);
      // The changes are the first row, so their line has the first number.
      const isOfChanges = line === 0 && row <= changesEnd;
      pen.strokeStyle = isOfChanges
        ? changes
        : (lines[rows.colorOf(line)] ?? '');
      pen.setLineDash(isOfChanges ? [2, 3] : []);
      pen.beginPath();
      pen.moveTo(x0, middleOf(row - 1));
      if (x0 !== x1) {
        // Beside what is told of a commit it runs straight down before it bends.
        const bend = y1 - ROW_HEIGHT / 2;
        pen.lineTo(x0, y1 - ROW_HEIGHT);
        pen.bezierCurveTo(x0, bend, x1, bend, x1, y1);
      } else {
        pen.lineTo(x1, y1);
      }
      pen.stroke();
    }
  }
}
