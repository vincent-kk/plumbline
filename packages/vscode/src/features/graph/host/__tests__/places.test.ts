// filid:contract AC-graph-host-places
import { beforeEach, describe, expect, it } from 'vitest';
import type { GraphHead } from '@plumbline/core/features/graph/data';
import { graphRowsOf } from '@plumbline/core/src/features/graph/data/__tests__/helpers/graphRowsOf';
import { createRowTeller, type RowTeller } from '../lib/graph/createRowTeller';
import { joinPieces } from '../lib/graph/joinPieces';
import type { HostMessage } from '../types/hostMessage';
import { idOf, line, piecesOf, type Row } from './helpers/piecesOf';

const main = (commit: number): GraphHead => ({
  ...{ kind: 'branch', name: 'main', commit: idOf(commit) },
});

describe('what the page holds while a graph is read again', () => {
  let said: HostMessage[];
  let teller: RowTeller;
  beforeEach(() => {
    said = [];
    let count = 0;
    teller = createRowTeller(
      (message) => said.push(message),
      () => (count += 1),
    );
  });
  /** What was told, but for the rows themselves, since the last time. */
  const heard = () =>
    said.splice(0).map((message) => {
      const { kind } = message;
      return kind === 'rows' ? `rows ${message.graph}` : { ...message };
    });
  const tell = (rows: readonly Row[], pieces = Infinity) =>
    piecesOf(rows)
      .slice(0, pieces)
      .forEach((piece) => teller.onPiece(piece));
  const at = (row: number) => teller.shown()!.row(row)!;

  it('is shown at once at first, with the commits that can be moved', () => {
    teller.onHead(main(1));
    tell(line(1, 5));
    teller.onEnd();
    expect(heard()).toEqual([
      ...['rows 1', { kind: 'own', graph: 1, rows: [0, 1, 2] }],
      ...[{ kind: 'place', graph: 1 }, 'rows 1'],
      { kind: 'own', graph: 1, rows: [0, 1, 2, 3, 4] },
    ]);
  });

  it('has other commits to move once another branch is checked out, though no row is another', () => {
    teller.onHead(main(1));
    tell(line(1, 3));
    teller.onEnd();
    heard();
    teller.onHead(main(2));
    teller.onHead(main(2));
    teller.onHead({ kind: 'detached', commit: idOf(2) });
    expect(heard()).toEqual([
      ...[{ kind: 'own', graph: 1, rows: [1, 2] }],
      { kind: 'own', graph: 1, rows: [] },
    ]);
  });

  it('stays until the first commit on the screen was told again', () => {
    tell(line(1, 60));
    teller.see(25, 25);
    teller.select([at(1), at(59)]);
    const before = teller.shown();
    heard();
    const [first, second, third, last] = piecesOf(
      ...([[[0, [1]], ...line(1, 60)], 20] as const),
    );
    teller.onPiece(first!);
    // A row that is pressed now is one of the graph on the screen.
    expect([heard(), teller.shown()]).toEqual([['rows 2'], before]);
    teller.onPiece(second!);
    // The commit is among these, but the rows end too soon below it.
    expect(heard()).toEqual(['rows 2']);
    teller.onPiece(third!);
    expect(heard()).toEqual([
      ...['rows 2', { kind: 'place', graph: 2 }],
      { kind: 'selection', graph: 2, rows: [2], gone: 1 },
    ]);
    expect(teller.shown()?.count).toBe(2);
    teller.onPiece(last!);
    teller.onEnd();
    expect(heard()).toEqual([
      ...['rows 2', { kind: 'selection', graph: 2, rows: [2, 60], gone: 0 }],
    ]);
  });

  it('goes at the end when that commit is gone, and so do the selected ones', () => {
    tell([[1, [2]], [0, [2]], ...line(2, 9)]);
    teller.see(1, 1);
    teller.select([at(0), at(4)]);
    heard();
    tell(line(2, 9));
    expect(heard()).toEqual(['rows 2', 'rows 2', 'rows 2']);
    teller.onEnd();
    expect(heard()).toEqual([
      ...[{ kind: 'place', graph: 2 }],
      { kind: 'selection', graph: 2, rows: [2], gone: 1 },
    ]);
    teller.onEnd();
    expect(heard()).toEqual([]);
  });

  it('is placed once, in the last graph, when that is overtaken', () => {
    tell(line(1, 9));
    teller.see(8, 8);
    heard();
    tell([[0, [1]], ...line(1, 9)], 2);
    tell([[90, [0]], [0, [1]], ...line(1, 9)]);
    teller.onEnd();
    const places = heard().filter((one) => typeof one !== 'string');
    expect(places).toEqual([{ kind: 'place', graph: 3 }]);
  });

  it('is an empty graph where there is no commit', () => {
    tell([]);
    teller.onEnd();
    expect(heard()).toEqual(['rows 1', { kind: 'place', graph: 1 }]);
    expect(teller.shown()?.size()).toBe(0);
  });

  it('is told whole to a page that was made anew', () => {
    teller.tellAgain();
    expect(heard()).toEqual([]);
    teller.onHead(main(1));
    tell(line(1, 5));
    teller.see(2, 2);
    teller.select([at(3)]);
    // Another one is on its way, and the first commit on the screen was not told in it yet.
    const [first, ...more] = piecesOf([[0, [1]], ...line(1, 5)]);
    teller.onPiece(first!);
    heard();
    teller.tellAgain();
    expect(heard()).toEqual([
      // `HEAD` and what a screen shows below it come at once.
      ...['rows 1'],
      { kind: 'own', graph: 1, rows: [0, 1, 2, 3, 4] },
      { kind: 'place', graph: 1 },
      { kind: 'selection', graph: 1, rows: [3], gone: 0 },
      ...['rows 2', { kind: 'own', graph: 2, rows: [1, 2] }],
    ]);
    more.forEach((piece) => teller.onPiece(piece));
    teller.onEnd();
    expect(heard()).toEqual([
      ...['rows 2', { kind: 'own', graph: 2, rows: [1, 2, 3, 4, 5] }],
      { kind: 'place', graph: 2 },
      { kind: 'selection', graph: 2, rows: [4], gone: 0 },
    ]);
  });

  it('is the same graph when its first pieces are joined', () => {
    const rows: Row[] = [[1, [2, 9]], [2, [3]], ...line(3, 9)];
    for (const length of [40, 64]) {
      const pieces = piecesOf(rows, 2, length);
      for (const end of [0, 2, 3, 6, 99]) {
        const joined = joinPieces(pieces, end);
        expect(graphRowsOf(joined)).toEqual(graphRowsOf(pieces));
        const first = joined[0]?.commits.length ?? 0;
        expect(first).toBeGreaterThanOrEqual(Math.min(end, rows.length));
        expect(first).toBeLessThan(Math.max(end, 2) + 2);
      }
    }
    expect(joinPieces([], 3)).toEqual([]);
  });

  it('is the whole graph of before when git fails, wherever the page was by then', () => {
    teller.onHead(main(1));
    tell(line(1, 9));
    teller.see(4, 4);
    teller.select([at(5)]);
    teller.onEnd();
    // The first commit on the screen did not come again.
    tell([[20, [1]], ...line(1, 9)], 1);
    heard();
    teller.onFail();
    expect([teller.shown()?.count, teller.latest()?.count]).toEqual([1, 1]);
    expect(heard()).toEqual([
      { kind: 'own', graph: 1, rows: [0, 1, 2, 3, 4, 5, 6, 7, 8] },
      { kind: 'selection', graph: 1, rows: [5], gone: 0 },
    ]);
    // The page stands at the top, and went to the new graph.
    teller.see(0, 0);
    tell([[20, [1]], ...line(1, 9)], 3);
    expect(teller.shown()?.count).toBe(3);
    heard();
    teller.onFail();
    expect(teller.shown()?.size()).toBe(9);
    expect(heard()).toEqual([
      ...['rows 1', 'rows 1', 'rows 1'],
      { kind: 'own', graph: 1, rows: [0, 1, 2, 3, 4, 5, 6, 7, 8] },
      { kind: 'place', graph: 1 },
      { kind: 'selection', graph: 1, rows: [5], gone: 0 },
    ]);
    teller.onFail();
    expect(heard()).toEqual([]);
    // What is told belongs to one graph, also when both are alike.
    tell(line(1, 9));
    heard();
    teller.onFail();
    expect(
      heard()
        .slice(3)
        .map((one) => typeof one === 'object' && one.kind),
    ).toEqual([...['own', 'place', 'selection']]);
  });

  it('is what came until git failed when there was none before', () => {
    tell(line(1, 9), 1);
    teller.onFail();
    expect(teller.shown()?.size()).toBe(3);
  });
});
