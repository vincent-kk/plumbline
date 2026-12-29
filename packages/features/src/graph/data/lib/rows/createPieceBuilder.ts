import type { Sha } from '@plumbline/tools/git';
import type { GraphPiece } from '../../types/graphRows';
import type { RowSource } from '../../types/rowSource';

/** Collects rows for the next piece. */
export interface PieceBuilder {
  add(row: RowSource): void;
  /** The rows collected since the last piece. */
  size(): number;
  /** Gives them as a piece and begins the next one. */
  take(): GraphPiece;
}

/** Creates the builder of one graph's pieces, which gives each commit its number. */
export function createPieceBuilder(): PieceBuilder {
  const numbers = new Map<Sha, number>();
  let rows: RowSource[] = [];
  let firstRow = 0;
  /** The commits that got their number since the last piece. */
  let named: Sha[] = [];
  const numberOf = (commit: Sha) => {
    const known = numbers.get(commit);
    if (known !== undefined) {
      return known;
    }
    named.push(commit);
    numbers.set(commit, numbers.size);
    return numbers.size - 1;
  };
  return {
    add: (row) => rows.push(row),
    size: () => rows.length,
    take: () => {
      const firstNewCommit = numbers.size;
      const commits = new Uint32Array(rows.length);
      const parentStarts = new Uint32Array(rows.length + 1);
      const parents: number[] = [];
      rows.forEach((row, at) => {
        commits[at] = numberOf(row.commit);
        parents.push(...row.parents.map(numberOf));
        parentStarts[at + 1] = parents.length;
      });
      const piece: GraphPiece = {
        firstRow,
        commits,
        parents: Uint32Array.from(parents),
        parentStarts,
        flags: Uint8Array.from(rows, ({ flags }) => flags),
        firstNewCommit,
        newIds: Uint8Array.from(Buffer.from(named.join(''), 'hex')),
        idBytes: rows[0]?.commit.length === 64 ? 32 : 20,
      };
      firstRow += rows.length;
      rows = [];
      named = [];
      return piece;
    },
  };
}
