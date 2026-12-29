// filid:contract AC-graph-host-rows
import { describe, expect, it } from 'vitest';
import { ROW_FLAG } from '@plumbline/core/features/graph/data';
import { createHeldGraph } from '../lib/graph/createHeldGraph';
import { ownRows } from '../lib/graph/ownRows';
import { idOf as id, piecesOf, type Row } from './helpers/piecesOf';

/** Makes the graph of some rows, told in pieces of a size. */
const graphOf = (rows: readonly Row[], pieceRows = 3, length = 40) => {
  const graph = createHeldGraph(5);
  piecesOf(rows, pieceRows, length).forEach(graph.add);
  return graph;
};
const branch = (commit: number) =>
  ({ kind: 'branch', name: 'main', commit: id(commit) }) as const;

describe('a graph that the page was told', () => {
  it.each([40, 64])(
    'knows each row and each commit, by ids of %i letters',
    (length) => {
      // Each commit has the one before it and one far below, so that ids come long before their rows.
      const all = Array.from({ length: 3_000 }, (_, at): Row => {
        const parents = [at + 1, at + 700].filter((one) => one < 3_000);
        return [at, parents, at % 2 === 0 ? ROW_FLAG.merge : ROW_FLAG.stash];
      });
      const graph = graphOf(all, 170, length);
      expect([graph.count, graph.size(), graph.pieces.length]).toEqual([
        ...[5, 3_000, 18],
      ]);
      for (const [at, parents] of all) {
        expect(graph.row(at)).toEqual({
          ...{ commit: id(at, length), parentCount: parents.length },
          ...{ isMerge: at % 2 === 0, isStash: at % 2 === 1, isCut: false },
          ...(at < 2_999 && { parentRow: at + 1 }),
          ...(at < 2_300 && { broughtRow: at + 700 }),
        });
      }
      const wanted = [2_999, 0, 1_234, 1_235, 7_777].map((one) =>
        id(one, length),
      );
      expect(
        [...graph.rowsOf(wanted)].toSorted(([, a], [, b]) => a - b),
      ).toEqual([
        ...[0, 1_234, 1_235, 2_999].map((at) => [id(at, length), at]),
      ]);
    },
  );

  it('has no row that was not told, though it was named as a parent', () => {
    const graph = graphOf([
      [1, [2]],
      [3, [2]],
    ]);
    expect(graph.row(0)?.parentRow).toBeUndefined();
    for (const row of [2, -1, 1.5, Number.NaN, 1e9]) {
      expect(graph.row(row)).toBeUndefined();
    }
    expect([...graph.rowsOf([id(2), id(3)])]).toEqual([[id(3), 1]]);
    expect(graphOf([]).row(0)).toBeUndefined();
  });
});

describe('the commits that can be moved', () => {
  const LINE: readonly Row[] = [
    ...([
      [9, [5]],
      [1, [2]],
      [2, [3]],
    ] as const),
    ...([
      [3, [4, 5], ROW_FLAG.merge],
      [4, [5]],
      [5, []],
    ] as const),
  ];
  it('are those from the end of the branch down to the first merge', () => {
    const graph = graphOf(LINE);
    expect(ownRows(graph, branch(1), 9)).toEqual([1, 2]);
    expect(ownRows(graph, branch(1), 1)).toEqual([1]);
    expect(ownRows(graph, branch(3), 9)).toEqual([]);
    expect(ownRows(graph, branch(4), 9)).toEqual([4, 5]);
    expect(ownRows(graph, branch(77), 9)).toEqual([]);
    const { commit } = branch(1);
    expect(ownRows(graph, { kind: 'detached', commit }, 9)).toEqual([]);
    expect(ownRows(graph, { kind: 'unborn', name: 'main' }, 9)).toEqual([]);
  });

  it('are told as far as they are known, and end where a shallow clone was cut', () => {
    expect(
      ownRows(
        graphOf([
          [1, [2]],
          [2, [3]],
        ]),
        branch(1),
        9,
      ),
    ).toEqual([0, 1]);
    const cut = graphOf([
      [1, [2]],
      [2, [], ROW_FLAG.parentsMissing],
    ]);
    expect(ownRows(cut, branch(1), 9)).toEqual([0]);
    expect([cut.isCut(), graphOf(LINE).isCut()]).toEqual([true, false]);
  });
});
