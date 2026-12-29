import type { LoadedGraph } from './createLoadedGraph';
import { pickRows, type Picked, type PickWay } from './pickRows';

/** How a row stands to what is picked. */
export interface RowPick {
  readonly isPicked: boolean;
  /** The keys stand on it, beside those that are picked. */
  readonly isReached: boolean;
  /** It cannot join those that are picked, which is seen before it is pressed. */
  readonly isApart: boolean;
}

/** What the user picked in the list. */
export interface Picks {
  readonly picked: Picked | undefined;
  /** Whether some of the picked commits are not among the rows that are here, though they may come. */
  readonly isAway: boolean;
  /** @returns Whether it can be picked in this way; else all stays as it is. */
  pick(row: number, way?: PickWay): boolean;
  /**
   * Finds the picked commits again after the rows, or what can be joined, changed.
   * @returns Whether several were picked and some of them are gone.
   */
  settle(): boolean;
  /**
   * Keeps what is picked now, for the press that comes next and can turn out to be a drag.
   * @param row - The one that is pressed.
   * @returns What picks it again, wherever its commits are by then. It does nothing when nothing was picked, when the
   *   row was picked already, or when something was picked after the press.
   */
  remember(row: number): () => void;
  /** Lets go of all but the row where the keys are. */
  narrow(): void;
  /** Forgets everything, as for another repository, which can have the same commits. */
  clear(): void;
  /** Tells how a row is to be shown. */
  of(row: number): RowPick;
}

/**
 * Creates the picks, none at first. They are kept by the ids of the commits, whose rows change.
 * @param onChange - Hears whenever rows are to be shown in another way.
 * @param onPick - Hears of another choice, not of rows that moved.
 */
export function createPicks(
  shown: () => LoadedGraph | undefined,
  onChange: () => void,
  onPick: (rows: readonly number[]) => void,
): Picks {
  let picked: Picked | undefined;
  let ids:
    | {
        readonly row: string;
        readonly anchor: string;
        readonly rows: readonly string[];
      }
    | undefined;
  /** The press that can be taken back, until something else is picked. */
  let press: { hasPicked: boolean } | undefined;
  /** Finds commits among the rows that are here; nothing when none of them is. */
  const found = ({ anchor, row: at, rows: all }: NonNullable<typeof ids>) => {
    const rowOf = (id: string) => shown()?.rowOf(id);
    const rows = all.flatMap((id) => rowOf(id) ?? []);
    const [first] = rows;
    if (first === undefined) {
      return undefined;
    }
    const row = rowOf(at) ?? first;
    return { row, anchor: rowOf(anchor) ?? row, rows };
  };
  return {
    get picked() {
      return picked;
    },
    get isAway() {
      return (ids?.rows.length ?? 0) > (picked?.rows.length ?? 0);
    },
    of: (row) => {
      const { row: at, rows = [] } = picked ?? {};
      const isPicked = rows.includes(row);
      return {
        ...{ isPicked, isReached: row === at && !isPicked },
        isApart: rows.length > 1 && !shown()?.own.includes(row),
      };
    },
    pick: (row, way = 'alone') => {
      const graph = shown();
      const next = graph && pickRows(graph.own, row, way, picked);
      if (graph === undefined || next === undefined) {
        return false;
      }
      picked = next;
      press = press?.hasPicked === false ? press : undefined;
      if (press !== undefined) {
        press.hasPicked = true;
      }
      const { idOf } = graph.placed;
      ids = {
        row: idOf(next.row),
        anchor: idOf(next.anchor),
        rows: next.rows.map(idOf),
      };
      onChange();
      onPick(next.rows);
      return true;
    },
    settle: () => {
      // Before that a commit can stand below the rows that are here.
      const isRead = shown()?.isWhole !== false;
      const before = ids?.rows ?? [];
      const here = before.filter((id) => shown()?.rowOf(id) !== undefined);
      picked = ids && found(ids);
      if (ids !== undefined && picked !== undefined && isRead) {
        ids = { ...ids, rows: here };
      }
      if (isRead && before.length > 1 && here.length === 0) {
        // Else it would be said with every later message.
        ids = undefined;
      }
      onChange();
      return isRead && before.length > 1 && here.length < before.length;
    },
    remember: (row) => {
      const before = picked?.rows.includes(row) ? undefined : ids;
      const own = { hasPicked: false };
      press = own;
      return () => {
        const again = before && found(before);
        if (press !== own || !own.hasPicked || again === undefined) {
          return;
        }
        [press, picked, ids] = [undefined, again, before];
        onChange();
        onPick(again.rows);
      };
    },
    narrow: () => {
      if (picked !== undefined && ids !== undefined) {
        const { row } = picked;
        picked = { row, anchor: row, rows: [row] };
        ids = { row: ids.row, anchor: ids.row, rows: [ids.row] };
        onChange();
      }
    },
    clear: () => {
      [picked, ids, press] = [undefined, undefined, undefined];
      onChange();
    },
  };
}
