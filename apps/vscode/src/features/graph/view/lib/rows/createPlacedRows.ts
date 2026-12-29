import type { PlacedRows, RowPiece } from '../../types/placedRows';
import { createLaneLayout } from '../lanes/createLaneLayout';
import { createCommitIds } from './createCommitIds';
import { createLineColors } from './createLineColors';

/** Numbers that no commit has: that of the row of the changes, and one that stands for `HEAD`. */
const CHANGES = 0xffffffff;
const HEAD = 0xfffffffe;

/** Where the rows of one piece are. */
interface Placed {
  readonly first: number;
  readonly commits: Uint32Array;
  readonly lanes: Uint32Array;
  readonly lines: Uint32Array;
  readonly flags: Uint8Array;
}

/**
 * Places rows as they come.
 * @param head - The full id of the commit of `HEAD`; missing when it has none.
 * @param hasChanges - Whether a row for what is not committed stands above the commits. It needs
 *   `HEAD` among the commits, since it leads there.
 */
export function createPlacedRows(
  head: string | undefined,
  hasChanges: boolean,
): PlacedRows {
  const offset = hasChanges && head !== undefined ? 1 : 0;
  const layout = createLaneLayout();
  const colors = createLineColors();
  const ids = createCommitIds();
  const pieces: Placed[] = [];
  let count = 0;
  let width = 0;
  let headNumber: number | undefined;
  let headRow: number | undefined;

  /** Puts the number that stands for `HEAD` in place of its own. */
  const withHead = (numbers: Uint32Array) =>
    headNumber !== undefined && numbers.includes(headNumber)
      ? numbers.map((one) => (one === headNumber ? HEAD : one))
      : numbers;
  const place = ({
    flags,
    parentStarts,
    ...rows
  }: Omit<RowPiece, 'newIds' | 'idBytes'>) => {
    const commits = withHead(rows.commits);
    const parents = withHead(rows.parents);
    const placed = layout.add({ commits, parents, parentStarts });
    placed.lanes.forEach((lane, at) => colors.add(lane, placed.lines[at] ?? 0));
    const at = commits.indexOf(HEAD);
    if (at >= 0) {
      headRow = count + at;
    }
    pieces.push({ ...placed, first: count, commits, flags });
    count += commits.length;
    ({ width } = placed);
  };
  const pieceOf = (row: number) => pieces.findLast(({ first }) => first <= row);
  const at = (row: number, field: 'lanes' | 'lines' | 'flags') => {
    const piece = pieceOf(row);
    return piece?.[field][row - piece.first] ?? 0;
  };

  if (offset === 1) {
    place({
      commits: Uint32Array.of(CHANGES),
      parents: Uint32Array.of(HEAD),
      parentStarts: Uint32Array.of(0, 1),
      flags: Uint8Array.of(0),
    });
  }
  return {
    offset,
    get count() {
      return count;
    },
    get width() {
      return width;
    },
    get headRow() {
      return headRow;
    },
    add: (piece) => {
      ids.add(piece);
      headNumber ??= head === undefined ? undefined : ids.numberOf(head);
      place(piece);
    },
    laneOf: (row) => at(row, 'lanes'),
    lineOf: (row) => at(row, 'lines'),
    colorOf: colors.of,
    flagsOf: (row) => at(row, 'flags'),
    idOf: (row) => {
      const piece = pieceOf(row);
      const commit = piece?.commits[row - piece.first];
      if (commit === undefined || commit === CHANGES) {
        return '';
      }
      return commit === HEAD ? (head ?? '') : ids.idOf(commit);
    },
    rowOf: (id) => {
      const commit = id === head ? HEAD : ids.numberOf(id);
      for (const { commits, first } of commit === undefined ? [] : pieces) {
        const found = commits.indexOf(commit ?? HEAD);
        if (found >= 0) {
          return first + found;
        }
      }
      return undefined;
    },
    segments: layout.segments,
  };
}
