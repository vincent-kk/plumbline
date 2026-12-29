// filid:contract AC-graph-view-picks
import { beforeEach, describe, expect, it } from 'vitest';
import { createGraphModel } from '../lib/model/createGraphModel';
import { createPicks, type Picks } from '../lib/model/createPicks';
import { heardRows, heardState } from './helpers/heardGraph';
import type { Commits } from './helpers/laneRows';

/** Commits below each other, each with its number as its id. */
const line = (first: number, last: number): Commits =>
  Array.from({ length: last - first + 1 }, (_, at) => [
    first + at,
    first + at === last ? [] : [first + at + 1],
  ]);

describe('what is picked', () => {
  let model: ReturnType<typeof createGraphModel>;
  let picks: Picks;
  let picked: (readonly number[])[];
  let changes: number;
  /** Tells a graph of these commits, of which the first ones can be joined. */
  const tell = (
    graph: number,
    commits: Commits,
    reading: 'reading' | 'whole' = 'whole',
    own = commits.length,
  ) => {
    heardRows(graph, commits).forEach(model.take);
    model.take({ kind: 'place', graph });
    const rows = Array.from({ length: own }, (_, row) => row);
    model.take({ kind: 'own', graph, rows });
    model.take(heardState(graph, reading));
  };
  beforeEach(() => {
    model = createGraphModel();
    [picked, changes] = [[], 0];
    picks = createPicks(
      () => model.shown,
      () => (changes += 1),
      (rows) => picked.push(rows),
    );
  });

  it('is nothing before there is a graph', () => {
    expect(picks.pick(0)).toBe(false);
    expect([picks.picked, picks.settle(), picked]).toEqual([
      ...[undefined, false, []],
    ]);
  });

  it('is told once for each choice, and stays when a row cannot be picked with the others', () => {
    tell(1, line(1, 5), 'whole', 3);
    expect(picks.pick(0)).toBe(true);
    expect(picks.pick(2, 'up-to')).toBe(true);
    expect(picks.pick(4, 'toggle')).toBe(false);
    expect(picks.picked?.rows).toEqual([0, 1, 2]);
    expect(picked).toEqual([[0], [0, 1, 2]]);
    expect(changes).toBe(2);
  });

  it('is shown on the rows, and on those that cannot join several', () => {
    tell(1, line(1, 5), 'whole', 3);
    picks.pick(0);
    const plain = { isPicked: false, isReached: false, isApart: false };
    expect(picks.of(0)).toEqual({ ...plain, isPicked: true });
    expect(picks.of(4)).toEqual(plain);
    picks.pick(1, 'up-to');
    expect(picks.of(4)).toEqual({ ...plain, isApart: true });
    picks.pick(2, 'reach');
    expect(picks.of(2)).toEqual({ ...plain, isReached: true });
  });

  it('goes with its commits to their rows in another graph, and nobody hears of a choice', () => {
    tell(1, line(3, 7));
    picks.pick(1);
    picks.pick(2, 'up-to');
    tell(2, line(1, 7));
    expect(picks.settle()).toBe(false);
    expect(picks.picked).toEqual({ row: 4, anchor: 3, rows: [3, 4] });
    expect(picked).toHaveLength(2);
  });

  it('keeps those that are here when some are gone, and says so once', () => {
    tell(1, line(1, 5));
    picks.pick(0);
    picks.pick(2, 'up-to');
    tell(2, line(2, 5));
    expect(picks.settle()).toBe(true);
    expect(picks.picked).toEqual({ row: 1, anchor: 1, rows: [0, 1] });
    expect([picks.isAway, picks.settle()]).toEqual([false, false]);
    tell(3, line(8, 9));
    expect(picks.settle()).toBe(true);
    expect([picks.picked, picks.settle()]).toEqual([undefined, false]);
  });

  it('waits for commits below the rows that are read by now', () => {
    tell(1, line(1, 5));
    picks.pick(1);
    picks.pick(4, 'up-to');
    tell(2, line(1, 3), 'reading');
    expect([picks.settle(), picks.isAway]).toEqual([false, true]);
    expect(picks.picked?.rows).toEqual([1, 2]);
    tell(3, line(1, 5));
    expect([picks.settle(), picks.isAway]).toEqual([false, false]);
    expect(picks.picked?.rows).toEqual([1, 2, 3, 4]);
  });

  it('is again what it was when a drag is given up, unless there was nothing or another choice since', () => {
    tell(1, line(1, 5));
    const nothing = picks.remember(3);
    picks.pick(3);
    nothing();
    expect(picks.picked?.rows).toEqual([3]);
    picks.pick(4, 'up-to');
    const several = picks.remember(0);
    picks.pick(0);
    [picked, changes] = [[], 0];
    several();
    expect(picks.picked).toEqual({ row: 4, anchor: 3, rows: [3, 4] });
    expect([picked, changes]).toEqual([[[3, 4]], 1]);
    // It is that already, so nobody has to hear of it.
    several();
    expect(changes).toBe(1);
    tell(2, line(3, 7));
    picks.settle();
    picks.pick(0);
    several();
    expect(picks.picked?.rows).toEqual([0]);
  });

  it('is found again among other rows when a drag is given up', () => {
    tell(1, line(3, 7));
    picks.pick(1);
    picks.pick(2, 'up-to');
    const again = picks.remember(0);
    picks.pick(0);
    tell(2, line(1, 7));
    picks.settle();
    picked = [];
    again();
    expect(picks.picked).toEqual({ row: 4, anchor: 3, rows: [3, 4] });
    expect(picked).toEqual([[3, 4]]);
    const gone = picks.remember(0);
    picks.pick(0);
    tell(3, line(1, 3));
    picks.settle();
    gone();
    expect(picks.picked?.rows).toEqual([0]);
  });

  it('is not brought back over a choice that was made since, or in another repository', () => {
    tell(1, line(1, 5));
    picks.pick(3);
    const first = picks.remember(0);
    picks.pick(0);
    picks.pick(1);
    first();
    expect(picks.picked?.rows).toEqual([1]);
    const second = picks.remember(0);
    picks.pick(0);
    // The next press may become a drag too.
    const third = picks.remember(2);
    second();
    expect(picks.picked?.rows).toEqual([0]);
    picks.pick(2);
    picks.clear();
    third();
    expect(picks.picked).toBeUndefined();
  });

  it('is not brought back when the row that is dragged was picked already', () => {
    tell(1, line(1, 5));
    picks.pick(1);
    picks.pick(2, 'up-to');
    const again = picks.remember(1);
    picks.pick(4);
    again();
    expect(picks.picked?.rows).toEqual([4]);
  });

  it('is only the row of the keys after a rewrite, and nothing in another repository', () => {
    tell(1, line(1, 5));
    picks.pick(1);
    picks.pick(3, 'up-to');
    picks.narrow();
    expect(picks.picked).toEqual({ row: 3, anchor: 3, rows: [3] });
    tell(2, line(1, 3));
    expect(picks.settle()).toBe(false);
    picks.pick(0);
    picks.clear();
    expect([picks.picked, picks.settle()]).toEqual([undefined, false]);
    expect(picks.of(0).isPicked).toBe(false);
  });
});
