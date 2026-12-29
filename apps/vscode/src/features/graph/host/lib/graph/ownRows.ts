import type { GraphHead } from '@plumbline/core/features/graph/data';
import type { HeldGraph } from './createHeldGraph';

/**
 * Finds the commits of the present branch that can be joined or moved: from its end down to the first
 * merge, or to where a shallow clone was cut, neither of them among these.
 * @param most - No more than so many.
 * @returns Their rows, the newest first, as far as they were told; none on no branch.
 */
export function ownRows(
  graph: HeldGraph,
  head: GraphHead,
  most: number,
): readonly number[] {
  if (head.kind !== 'branch') {
    return [];
  }
  const rows: number[] = [];
  let next = graph.rowsOf([head.commit]).get(head.commit);
  while (next !== undefined && rows.length < most) {
    const row = graph.row(next);
    if (row === undefined || row.isMerge || row.isCut) {
      break;
    }
    rows.push(next);
    next = row.parentRow;
  }
  return rows;
}
