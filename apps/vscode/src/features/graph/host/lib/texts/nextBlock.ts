import { POLICY } from '../../constants/policy';
import type { TextTable } from './createTextTable';

/** The rows on the screen, and the way that they went there. */
export interface ScrolledRows {
  readonly first: number;
  readonly last: number;
  readonly isDown: boolean;
}

/** Gives the block that a page would come to soon; nothing while it is far enough from the end of what is known. */
function blockAhead(
  { graph, missing }: TextTable,
  { first, isDown, last }: ScrolledRows,
): readonly [number, number] | undefined {
  const { rows } = isDown
    ? missing(first, last + 1 + POLICY.textsAhead)
    : missing(first - POLICY.textsAhead, last + 1);
  const next = isDown ? rows[0] : rows.at(-1);
  if (next === undefined) {
    return undefined;
  }
  return isDown
    ? [next, Math.min(graph.size(), next + POLICY.textsInBlock)]
    : [Math.max(0, next + 1 - POLICY.textsInBlock), next + 1];
}

/**
 * Tells which rows are to be read next: those that the page would come to soon, and then the first ones of the graph.
 * @param table - What is known.
 * @param seen - Missing before the page said what it shows.
 * @returns The first row and the one after the last; nothing when enough is known.
 */
export function nextBlock(
  table: TextTable,
  seen: ScrolledRows | undefined,
): readonly [number, number] | undefined {
  const ahead = seen && blockAhead(table, seen);
  if (ahead !== undefined) {
    return ahead;
  }
  return table.missing(0, POLICY.textsFirst).rows.length > 0
    ? [0, POLICY.textsFirst]
    : undefined;
}
