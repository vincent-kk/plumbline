import { ROW_FLAG } from '@plumbline/core/features/graph/data/constants/rowFlag';
import { ROW_HEIGHT } from '../../constants/sizes';
import type { PlacedRows } from '../../types/placedRows';
import type { Gap, RowRange } from '../../types/rowPlace';
import { laneX } from '../rows/laneX';
import { rowTop } from '../rows/rowTop';
import { drawDot } from './drawDot';
import { drawSegments } from './drawSegments';
import { readLineColors } from './readLineColors';

/**
 * Draws the lines and dots of some rows on a canvas that lies over them and scrolls with them.
 * @param width - That of the column of the graph.
 */
export function drawLanes(
  canvas: HTMLCanvasElement,
  rows: PlacedRows,
  { from, to }: RowRange,
  width: number,
  gap?: Gap,
): void {
  const start = rowTop(from, gap);
  const height = rowTop(to, gap) - start;
  const scale = window.devicePixelRatio;
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  Object.assign(canvas.style, {
    width: `${width}px`,
    height: `${height}px`,
    top: `${start}px`,
  });
  const pen = canvas.getContext('2d');
  if (pen === null) {
    return;
  }
  const inks = readLineColors();
  const { back, changes, lines } = inks;
  // The scenes' check reads them here: in a picture a line is not to be told from its smooth edge.
  canvas.dataset.colors = [...lines, changes].join(';');
  pen.scale(scale, scale);
  pen.translate(0, -start);
  const middleOf = (row: number) => rowTop(row, gap) + ROW_HEIGHT / 2;
  // The lines below the last row are told of by the row after it.
  const end = Math.min(to + 1, rows.count);
  drawSegments(pen, rows, { from, to: end }, inks, width, middleOf);
  for (let row = from; row < to; row++) {
    const [x, y] = [laneX(rows.laneOf(row)), middleOf(row)];
    const flags = rows.flagsOf(row);
    const isChanges = row < rows.offset;
    const color = isChanges
      ? changes
      : (lines[rows.colorOf(rows.lineOf(row))] ?? '');
    if ((flags & ROW_FLAG.parentsMissing) > 0) {
      pen.strokeStyle = color;
      pen.setLineDash([2, 3]);
      pen.beginPath();
      pen.moveTo(x, y);
      pen.lineTo(x, y + ROW_HEIGHT / 2);
      pen.stroke();
    }
    const isHead = row === rows.headRow;
    drawDot(pen, { x, y, flags, isHead, color }, back, width);
  }
}
