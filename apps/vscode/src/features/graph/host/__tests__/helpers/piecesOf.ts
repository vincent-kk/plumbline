import { createPieceBuilder } from '@plumbline/core/src/features/graph/data/lib/rows/createPieceBuilder';

/** A commit by a number, those before it, and a sum of `ROW_FLAG`. */
export type Row = readonly [number, readonly number[], number?];

/** An id by a number; those of a hundred begin alike. */
export const idOf = (number: number, length = 40) =>
  `${Math.floor(number / 100)}`.padStart(8, '0') +
  `${number}`.padStart(length - 8, '0');

/** Commits one after the other, from one number up to another. */
export const line = (first: number, last: number): Row[] =>
  Array.from({ length: last - first + 1 }, (_, at) => [
    ...([first + at, first + at < last ? [first + at + 1] : []] as const),
  ]);

/** Makes the pieces of a graph, of so many rows each; one without a row for none. */
export function piecesOf(rows: readonly Row[], pieceRows = 3, length = 40) {
  const builder = createPieceBuilder();
  const pieces = rows.flatMap(([commit, parents, flags = 0], at) => {
    builder.add({
      commit: idOf(commit, length),
      parents: parents.map((one) => idOf(one, length)),
      flags,
    });
    const isFull = (at + 1) % pieceRows === 0 || at === rows.length - 1;
    return isFull ? [builder.take()] : [];
  });
  return pieces.length === 0 ? [builder.take()] : pieces;
}
