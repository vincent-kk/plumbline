import { ROW_FLAG } from '@plumbline/core/features/graph/data/constants/rowFlag';

/** From the middle of a mark to its outer edge. */
const REACH = 4;
/** The same for `HEAD`, whose ring would else have too small a hole to be seen as one. */
const HEAD_REACH = 5;
/** The breadth of the line around it. */
const LINE = 2;
const TURN = 2 * Math.PI;

/** What the dot of a row is. */
export interface Dot {
  readonly x: number;
  readonly y: number;
  /** A sum of `ROW_FLAG`. */
  readonly flags: number;
  readonly isHead: boolean;
  readonly color: string;
}

/**
 * Draws the dot of a row. It tells its kind by its form: `HEAD` alone is a ring, and a stash a square. A merge is a dot like
 * others, since the lines that meet in it tell of it. A dot beyond the column gives way to the head of an arrow at its edge.
 * @param back - The color behind it, which parts it from the lines.
 * @param width - That of the column.
 */
export function drawDot(
  pen: CanvasRenderingContext2D,
  { color, flags, isHead, x, y }: Dot,
  back: string,
  width: number,
): void {
  pen.lineWidth = LINE;
  pen.strokeStyle = color;
  pen.setLineDash([]);
  pen.beginPath();
  if (x + REACH > width) {
    pen.fillStyle = color;
    pen.moveTo(width - 7, y - 5);
    pen.lineTo(width - 1, y);
    pen.lineTo(width - 7, y + 5);
    pen.fill();
    return;
  }
  const isStash = (flags & ROW_FLAG.stash) > 0;
  const isHollow = isStash || isHead;
  const reach = isHead ? HEAD_REACH : REACH;
  /** Where the middle of the line runs. */
  const radius = reach - LINE / 2;
  pen.fillStyle = back;
  pen.arc(x, y, reach + 1, 0, TURN);
  pen.fill();
  pen.beginPath();
  if (isStash) {
    pen.rect(x - radius, y - radius, 2 * radius, 2 * radius);
  } else {
    pen.arc(x, y, radius, 0, TURN);
  }
  pen.fillStyle = isHollow ? back : color;
  pen.fill();
  pen.stroke();
}
