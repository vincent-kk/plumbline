import type { GraphPiece } from '../../types/graphRows';

/** One row of joined pieces, with ids in the place of numbers. */
export interface GraphRow {
  readonly commit: string;
  readonly parents: readonly string[];
  readonly flags: number;
}

/** Joins pieces as a view would, and checks that they follow each other. */
export function graphRowsOf(pieces: readonly GraphPiece[]): GraphRow[] {
  const ids: string[] = [];
  const rows: GraphRow[] = [];
  const places: { commit: number; parents: number[] }[] = [];
  for (const piece of pieces) {
    const { idBytes, newIds, parentStarts } = piece;
    if (
      piece.firstRow !== places.length ||
      piece.firstNewCommit !== ids.length
    ) {
      throw new Error('a piece does not follow the one before');
    }
    for (let at = 0; at < newIds.length; at += idBytes) {
      const id = Buffer.from(newIds.subarray(at, at + idBytes));
      ids.push(id.toString('hex'));
    }
    piece.commits.forEach((commit, row) => {
      const parents = piece.parents.slice(
        parentStarts[row],
        parentStarts[row + 1],
      );
      places.push({ commit, parents: [...parents] });
      rows.push({
        commit: ids[commit] ?? 'unknown',
        parents: [...parents].map((parent) => ids[parent] ?? 'unknown'),
        flags: piece.flags[row] ?? NaN,
      });
    });
  }
  return rows;
}
