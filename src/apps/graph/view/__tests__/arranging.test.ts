// filid:contract AC-graph-view-arranging
import { describe, expect, it } from 'vitest';
import { dropTarget } from '../lib/model/dropTarget';
import { moveByOne } from '../lib/model/moveByOne';
import { pickRows } from '../lib/model/pickRows';
import { planRows } from '../lib/operations/planRows';

/** The commits of the branch; 3 and 5 are rows of others. */
const OWN = [1, 2, 4, 6];
const rowsOf = (groups: ReturnType<typeof planRows>) =>
  groups?.map(({ rows }) => rows);

describe('a place for dragged commits', () => {
  it('is the row in its middle, and a place between above and below it', () => {
    expect(dropTarget(OWN, 2, 0.5)?.place).toEqual({ how: 'onto', row: 2 });
    const upper = dropTarget(OWN, 2, 0.1);
    expect(upper).toEqual({
      place: { how: 'below', row: 1 },
      edge: 2,
      above: 1,
      below: 2,
    });
    const lower = dropTarget(OWN, 2, 0.9);
    expect(lower).toEqual({
      place: { how: 'below', row: 2 },
      edge: 3,
      above: 2,
      below: 4,
    });
  });

  it('is between the commits beside it on a row of another branch', () => {
    const between = {
      place: { how: 'below', row: 2 },
      edge: 3,
      above: 2,
      below: 4,
    };
    expect([0.1, 0.5, 0.9].map((within) => dropTarget(OWN, 3, within))).toEqual(
      [between, between, between],
    );
  });

  it('is above the newest and below the oldest, and nowhere further', () => {
    expect(dropTarget(OWN, 1, 0.1)).toEqual({
      place: { how: 'above', row: 1 },
      edge: 1,
      below: 1,
    });
    expect(dropTarget(OWN, 6, 0.9)).toEqual({
      place: { how: 'below', row: 6 },
      edge: 7,
      above: 6,
    });
    expect([dropTarget(OWN, 0, 0.5), dropTarget(OWN, 7, 0.5)]).toEqual([
      undefined,
      undefined,
    ]);
  });
});

describe('a plan', () => {
  it('joins into the commit they are dropped on, the oldest first', () => {
    expect(rowsOf(planRows(OWN, [1], { how: 'onto', row: 2 }))).toEqual([
      [2, 1],
    ]);
    expect(rowsOf(planRows(OWN, [6], { how: 'onto', row: 2 }))).toEqual([
      [4],
      [6, 2],
      [1],
    ]);
  });

  it('begins with the first commit that changes its place', () => {
    expect(rowsOf(planRows(OWN, [1], { how: 'below', row: 4 }))).toEqual([
      [1],
      [4],
      [2],
    ]);
    expect(rowsOf(planRows(OWN, [6], { how: 'above', row: 1 }))).toEqual([
      [4],
      [2],
      [1],
      [6],
    ]);
  });

  it('keeps the order of several that are moved', () => {
    expect(rowsOf(planRows(OWN, [1, 2], { how: 'below', row: 4 }))).toEqual([
      [2],
      [1],
      [4],
    ]);
  });

  it('is none when nothing changes or a commit cannot be moved', () => {
    const none = [
      planRows(OWN, [1], { how: 'below', row: 1 }),
      planRows(OWN, [2], { how: 'below', row: 1 }),
      planRows(OWN, [3], { how: 'onto', row: 2 }),
      planRows(OWN, [1], { how: 'onto', row: 5 }),
      planRows(OWN, [], { how: 'onto', row: 2 }),
    ];
    expect(none).toEqual(none.map(() => undefined));
  });
});

describe('picking', () => {
  const one = { row: 2, anchor: 2, rows: [2] };

  it('takes one row, or all commits of the branch up to it from where it began', () => {
    expect(pickRows(OWN, 2, 'alone')).toEqual(one);
    const down = { row: 6, anchor: 2, rows: [2, 4, 6] };
    expect(pickRows(OWN, 6, 'up-to', one)).toEqual(down);
    const up = { row: 1, anchor: 2, rows: [1, 2] };
    expect(pickRows(OWN, 1, 'up-to', down)).toEqual(up);
    expect(pickRows(OWN, 6, 'alone', up)?.rows).toEqual([6]);
  });

  it('adds one after the other and lets go of it again, but never of the last', () => {
    const two = pickRows(OWN, 6, 'toggle', one);
    expect(two).toEqual({ row: 6, anchor: 6, rows: [2, 6] });
    expect(pickRows(OWN, 1, 'toggle', two)?.rows).toEqual([1, 2, 6]);
    expect(pickRows(OWN, 2, 'toggle', two)).toEqual({
      row: 2,
      anchor: 2,
      rows: [6],
    });
    expect(pickRows(OWN, 2, 'toggle', one)).toEqual(one);
  });

  it('goes elsewhere without letting go of what is picked', () => {
    expect(pickRows(OWN, 6, 'reach', one)).toEqual({ ...one, row: 6 });
  });

  it('takes no row together that cannot be joined, and tells so', () => {
    const other = pickRows(OWN, 3, 'alone', one);
    expect(other?.rows).toEqual([3]);
    const refused = [
      pickRows(OWN, 3, 'up-to', one),
      pickRows(OWN, 3, 'toggle', one),
      pickRows(OWN, 2, 'up-to', other),
      pickRows(OWN, 2, 'toggle', other),
    ];
    expect(refused).toEqual(refused.map(() => undefined));
  });
});

describe('moving by one place', () => {
  it('goes past the next commit of the branch, for all that are picked', () => {
    expect(moveByOne(OWN, [2], 1)).toEqual({ how: 'below', row: 4 });
    expect(moveByOne(OWN, [2, 4], -1)).toEqual({ how: 'above', row: 1 });
    expect(moveByOne(OWN, [2, 4], 1)).toEqual({ how: 'below', row: 6 });
  });

  it('ends where the commits that can be moved end', () => {
    const none = [
      moveByOne(OWN, [1], -1),
      moveByOne(OWN, [6], 1),
      moveByOne(OWN, [3], 1),
      moveByOne(OWN, [], 1),
      moveByOne(OWN, [1, 4], 1),
    ];
    expect(none).toEqual(none.map(() => undefined));
  });
});
