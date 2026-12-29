import type {
  GraphChanges,
  GraphPiece,
} from '@plumbline/core/features/graph/data';
import type { GraphState } from '#vscode/features/graph/host';
import type { PlacedRows } from '../../types/placedRows';
import { createPlacedRows } from '../rows/createPlacedRows';

/** One graph as far as it was told, with the row of the changes above it. */
export interface LoadedGraph {
  /** Its count, which every message about its rows names. */
  readonly graph: number;
  readonly placed: PlacedRows;
  /** The commit of `HEAD` that it was placed for. */
  readonly head: string | undefined;
  /** Whether all rows have come. */
  readonly isWhole: boolean;
  /** The rows of the commits that can be joined or moved, from the top. */
  readonly own: readonly number[];
  add(piece: GraphPiece): void;
  /** The row of the host for one of the page, and the other way round. */
  hostRow(row: number): number;
  pageRow(row: number): number;
  /** The row of an id; that of the changes for an empty one. */
  rowOf(id: string): number | undefined;
  /** Hears what may add or take away the row of the changes. @returns Whether the rows moved. */
  setChanges(head: string | undefined, changes: GraphChanges): boolean;
  /** @returns Whether the rows moved. */
  setState(state: GraphState): boolean;
  /** @param rows - As the host counts them, without the row of the changes. */
  setOwn(rows: readonly number[]): void;
}

const isAny = ({ changed, operation, untracked }: GraphChanges) =>
  changed + untracked > 0 || operation !== undefined;

/**
 * Creates a graph without rows. It keeps the pieces, since the row of the changes comes and goes
 * while the commits stay: they are placed again then, which takes a few milliseconds.
 */
export function createLoadedGraph(
  graph: number,
  firstHead: string | undefined,
  firstChanges: GraphChanges,
): LoadedGraph {
  const pieces: GraphPiece[] = [];
  let head = firstHead;
  let changes = firstChanges;
  let isWhole = false;
  let own: readonly number[] = [];
  let placed = createPlacedRows(head, isAny(changes));
  /** Places all again when `HEAD` or the need for the row of the changes is another one. */
  const settle = (before: string | undefined) => {
    // A line to a `HEAD` that is not in the graph would lead nowhere.
    const isLost = isWhole && placed.headRow === undefined;
    const offset = isAny(changes) && head !== undefined && !isLost ? 1 : 0;
    if (before === head && offset === placed.offset) {
      return false;
    }
    placed = createPlacedRows(head, offset === 1);
    pieces.forEach(placed.add);
    return true;
  };
  return {
    graph,
    get head() {
      return head;
    },
    get placed() {
      return placed;
    },
    get isWhole() {
      return isWhole;
    },
    get own() {
      return own.map((row) => row + placed.offset);
    },
    hostRow: (row) => row - placed.offset,
    pageRow: (row) => row + placed.offset,
    rowOf: (id) =>
      id === '' ? (placed.offset === 1 ? 0 : undefined) : placed.rowOf(id),
    add: (piece) => {
      pieces.push(piece);
      placed.add(piece);
    },
    setChanges: (nextHead, nextChanges) => {
      const before = head;
      head = nextHead;
      changes = nextChanges;
      return settle(before);
    },
    setState: ({ reading }) => {
      isWhole = reading === 'whole';
      return settle(head);
    },
    setOwn: (rows) => {
      own = rows;
    },
  };
}
