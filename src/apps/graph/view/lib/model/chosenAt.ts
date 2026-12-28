import type { LoadedGraph } from './createLoadedGraph';
import type { Picked } from './pickRows';

/** The commits that something is done with. They are told once, so that all of it is about the same ones. */
export interface Chosen {
  /** The row it was told for, and all that go with it, from the top; both as they were then. */
  readonly row: number;
  readonly rows: readonly number[];
  /** The ids of the same. */
  readonly id: string;
  readonly commits: readonly string[];
}

/**
 * Tells what a menu, a key, a button or a drag on a row is about: all that is picked when the row is one
 * of these, else the row alone. The keys can stand on a row beside those that are picked.
 */
export function chosenAt(
  { placed }: Pick<LoadedGraph, 'placed'>,
  picked: Picked | undefined,
  row: number,
): Chosen {
  const rows = picked?.rows.includes(row) ? picked.rows : [row];
  return {
    ...{ row, rows, id: placed.idOf(row) },
    commits: rows.map(placed.idOf),
  };
}
