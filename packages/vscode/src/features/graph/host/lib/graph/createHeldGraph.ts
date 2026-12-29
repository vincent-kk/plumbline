import { ROW_FLAG, type GraphPiece } from '@plumbline/core/features/graph/data';
import type { Sha } from '@plumbline/core/tools/git';
import { createIdStore } from './createIdStore';

/** One row, as far as the host needs it. */
export interface HeldRow {
  readonly commit: Sha;
  readonly isMerge: boolean;
  readonly isStash: boolean;
  /** A shallow clone left its parents out. */
  readonly isCut: boolean;
  /** The row of its first parent; missing when it has none or that was not told yet. */
  readonly parentRow?: number;
  /** The row of the side that a merge brought in; missing as well when it is none. */
  readonly broughtRow?: number;
  readonly parentCount: number;
}

/** A graph as the page knows it. */
export interface HeldGraph {
  /** Its number to the page. */
  readonly count: number;
  /** What it was told in, to tell it again. */
  readonly pieces: readonly GraphPiece[];
  /** Whether a shallow clone was cut at one of its rows. */
  isCut(): boolean;
  /** The rows told so far. */
  size(): number;
  add(piece: GraphPiece): void;
  /** Gives a row; nothing for one that was not told. */
  row(row: number): HeldRow | undefined;
  /** Gives the commits of the rows from one to before another, in their order. */
  commits(first: number, end: number): readonly Sha[];
  /** Gives the rows whose commit has an id that begins so. */
  rowsFrom(beginning: string): readonly number[];
  /** Gives the rows of those of some commits that have one. */
  rowsOf(commits: readonly Sha[]): ReadonlyMap<Sha, number>;
}

/** Creates a graph without a row, which keeps the pieces it gets and nothing for each row. */
export function createHeldGraph(count: number): HeldGraph {
  const pieces: GraphPiece[] = [];
  const ids = createIdStore();
  /** For each number of a commit the row after its own; 0 while that was not told. */
  let rowAfter = new Uint32Array(1_024);
  let size = 0;
  let isCut = false;
  const rowOfNumber = (commit: number) => {
    const after = rowAfter[commit] ?? 0;
    return after === 0 ? undefined : after - 1;
  };
  return {
    count,
    pieces,
    size: () => size,
    isCut: () => isCut,
    add: (piece) => {
      pieces.push(piece);
      ids.add(piece);
      isCut ||= piece.flags.some(
        (flags) => (flags & ROW_FLAG.parentsMissing) !== 0,
      );
      const { commits, firstNewCommit, firstRow, idBytes, newIds } = piece;
      const known = firstNewCommit + newIds.length / idBytes;
      if (known > rowAfter.length) {
        const more = new Uint32Array(2 * known);
        more.set(rowAfter);
        rowAfter = more;
      }
      commits.forEach((commit, at) => (rowAfter[commit] = firstRow + at + 1));
      size = firstRow + commits.length;
    },
    row: (row) => {
      const piece = pieces.findLast(({ firstRow }) => firstRow <= row);
      const at = row - (piece?.firstRow ?? 0);
      const number = piece?.commits[at];
      const commit = number === undefined ? undefined : ids.idOf(number);
      if (piece === undefined || commit === undefined) {
        return undefined;
      }
      const { flags, parents, parentStarts } = piece;
      const has = (flag: number) => ((flags[at] ?? 0) & flag) !== 0;
      const start = parentStarts[at] ?? 0;
      const parentCount = (parentStarts[at + 1] ?? start) - start;
      const parentAt = (which: number) =>
        which < parentCount
          ? rowOfNumber(parents[start + which] ?? -1)
          : undefined;
      const [parentRow, broughtRow] = [parentAt(0), parentAt(1)];
      return {
        ...{ commit, parentCount },
        isMerge: has(ROW_FLAG.merge),
        isStash: has(ROW_FLAG.stash),
        isCut: has(ROW_FLAG.parentsMissing),
        ...(parentRow !== undefined && { parentRow }),
        ...(broughtRow !== undefined && { broughtRow }),
      };
    },
    commits: (first, end) =>
      pieces.flatMap(({ commits, firstRow }) =>
        Array.from(
          commits.subarray(
            Math.max(0, first - firstRow),
            Math.max(0, end - firstRow),
          ),
          (commit) => ids.idOf(commit) ?? '',
        ),
      ),
    rowsFrom: (beginning) =>
      ids.numbersFrom(beginning).flatMap((commit) => rowOfNumber(commit) ?? []),
    rowsOf: (commits) => {
      const rows = new Map<Sha, number>();
      ids.numbersOf(commits).forEach((number, commit) => {
        const row = rowOfNumber(number);
        if (row !== undefined) {
          rows.set(commit, row);
        }
      });
      return rows;
    },
  };
}
