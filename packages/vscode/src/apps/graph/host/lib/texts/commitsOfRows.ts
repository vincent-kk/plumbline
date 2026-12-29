import type { Sha } from '@plumbline/core/tools/git';
import type { HeldGraph } from '../graph/createHeldGraph';

/**
 * Gives the commits of some rows of a graph, in the same order. An id is a text that is made anew each time, and those of a
 * large graph take a tenth of a second and more, so none is made for a row between them.
 * @param rows - From the top, each once. They are read in blocks, so that most of them stand in long runs.
 */
export function commitsOfRows(
  graph: Pick<HeldGraph, 'commits'>,
  rows: readonly number[],
): readonly Sha[] {
  const runs: (readonly Sha[])[] = [];
  let first = rows[0] ?? 0;
  rows.forEach((row, at) => {
    const next = rows[at + 1];
    if (next !== row + 1) {
      runs.push(graph.commits(first, row + 1));
      first = next ?? first;
    }
  });
  return runs.flat();
}
