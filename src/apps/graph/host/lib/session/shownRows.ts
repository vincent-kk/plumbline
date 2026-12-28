import { HOST_REFUSAL } from '../../constants/refusals';
import type { HostRefusal } from '../../types/hostMessage';
import type { HeldGraph, HeldRow } from '../graph/createHeldGraph';

/** Rows of the graph on the screen. */
export interface ShownRows {
  readonly graph: HeldGraph;
  readonly held: readonly HeldRow[];
}

/**
 * Finds rows that a message names.
 * @param shown - The graph on the screen.
 * @param count - That of the graph whose rows are meant.
 * @returns Them with their graph, or why the page cannot mean them.
 */
export function shownRows(
  shown: HeldGraph | undefined,
  count: number,
  rows: readonly number[],
): ShownRows | HostRefusal {
  if (shown?.count !== count) {
    return HOST_REFUSAL.staleGraph;
  }
  const held = rows.flatMap((row) => shown.row(row) ?? []);
  return held.length === rows.length
    ? { graph: shown, held }
    : HOST_REFUSAL.notShown;
}
