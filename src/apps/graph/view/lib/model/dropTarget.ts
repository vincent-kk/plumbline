import type { Place } from '../operations/planRows';

/** Where dragged commits would go. */
export interface DropTarget {
  readonly place: Place;
  /** The row that is marked, or before which a line is drawn. */
  readonly edge: number;
  /** The rows of the commits it would lie between, above and below, or that it is joined with. */
  readonly above?: number;
  readonly below?: number;
}

/** The middle of a row takes a commit in; above and below it are the places between. */
const MIDDLE = { from: 0.25, to: 0.75 };

/**
 * Finds where commits under the pointer would go. The rows of other branches between two commits
 * stand for the place between them, since only the order on the current branch changes.
 * @param own - The rows of the commits that can be moved, from the top.
 * @param within - How far down in the row the pointer is, from 0 to 1.
 * @returns Nothing outside of the commits that can be moved.
 */
export function dropTarget(
  own: readonly number[],
  row: number,
  within: number,
): DropTarget | undefined {
  const isOwn = own.includes(row);
  if (isOwn && within >= MIDDLE.from && within <= MIDDLE.to) {
    return { place: { how: 'onto', row }, edge: row, above: row };
  }
  const isUpper = isOwn && within < MIDDLE.from;
  const above = own.findLast((one) => (isUpper ? one < row : one <= row));
  if (above === undefined) {
    return isOwn
      ? { place: { how: 'above', row }, edge: row, below: row }
      : undefined;
  }
  const below = own.find((one) => one > above);
  if (below === undefined && !isOwn) {
    return undefined;
  }
  return {
    place: { how: 'below', row: above },
    edge: isUpper ? row : above + 1,
    above,
    ...(below !== undefined && { below }),
  };
}
