// filid:contract AC-graph-view-rows
import { describe, expect, it } from 'vitest';
import { LINE_COLOR_COUNT } from '../constants/sizes';
import { createPlacedRows } from '../lib/rows/createPlacedRows';
import type { PlacedRows } from '../types/placedRows';
import type { Commits } from './helpers/laneRows';
import { idOf, piecesOf, renumbered } from './helpers/piecesOf';
import { randomCommits } from './helpers/randomCommits';

/** Two branches: 0 and 2 on the one of the first row, 1 on the other, both from 3. */
const TWO: Commits = [
  [0, [1]],
  [2, [3]],
  [1, [3]],
  [3, []],
];
const placed = (
  commits: Commits,
  { head, sizes }: { head?: number; sizes?: readonly number[] } = {},
  hasChanges = false,
) => {
  const rows = createPlacedRows(
    head === undefined ? undefined : idOf(head),
    hasChanges,
  );
  piecesOf(commits, sizes).forEach(rows.add);
  return rows;
};
const told = (rows: PlacedRows) =>
  Array.from({ length: rows.count }, (_, row) => [
    rows.idOf(row),
    rows.laneOf(row),
    rows.lineOf(row),
    rows.colorOf(rows.lineOf(row)),
    rows.flagsOf(row),
  ]);
/** The rows a line can be followed to from the first one, down to where it ends. */
const endOfFirstLine = (rows: PlacedRows) => {
  const { segments, segmentStarts } = rows.segments(0, rows.count);
  let lane = rows.laneOf(0);
  for (let row = 1; row < rows.count; row++) {
    const above = segments.subarray(
      (segmentStarts[row] ?? 0) * 3,
      (segmentStarts[row + 1] ?? 0) * 3,
    );
    for (let at = 0; at < above.length; at += 3) {
      if (above[at] === lane && above[at + 2] === 0) {
        lane = above[at + 1] ?? lane;
        if (rows.laneOf(row) === lane) {
          return row;
        }
        break;
      }
    }
  }
  return undefined;
};

describe('the placed rows', () => {
  it.each([1, 2, 3, 4])(
    'are the same in pieces as all at once, seed %i',
    (seed) => {
      const commits = renumbered(randomCommits(700, seed));
      const head = 40;
      const whole = placed(commits, { head }, true);
      const pieces = placed(commits, { head, sizes: [3, 60, 200] }, true);
      expect(told(pieces)).toEqual(told(whole));
      expect(pieces.headRow).toBe(whole.headRow);
      expect(pieces.width).toBe(whole.width);
      expect(pieces.segments(100, 160)).toEqual(whole.segments(100, 160));
    },
  );

  it('find each other by row and id', () => {
    const rows = placed(TWO, { head: 1, sizes: [2] });
    expect([0, 1, 2, 3].map(rows.idOf)).toEqual([0, 2, 1, 3].map(idOf));
    expect([0, 2, 1, 3].map((one) => rows.rowOf(idOf(one)))).toEqual([
      0, 1, 2, 3,
    ]);
    expect(rows.rowOf(idOf(9))).toBeUndefined();
    expect(rows.rowOf(idOf(1).slice(0, 8))).toBeUndefined();
  });

  it('lead from the changes to `HEAD`, whichever piece names it', () => {
    for (const sizes of [[], [1], [2]]) {
      const rows = placed(TWO, { head: 1, sizes }, true);
      expect(rows.offset).toBe(1);
      expect(rows.idOf(0)).toBe('');
      expect(rows.headRow).toBe(3);
      expect(endOfFirstLine(rows)).toBe(3);
    }
  });

  it('do not know the row of `HEAD` before it came', () => {
    const rows = createPlacedRows(idOf(1), true);
    const [first, second] = piecesOf(TWO, [2]);
    rows.add(first!);
    expect(rows.headRow).toBeUndefined();
    rows.add(second!);
    expect(rows.headRow).toBe(3);
  });

  it('have no row of changes without a commit of `HEAD`', () => {
    expect(placed(TWO, {}, true)).toMatchObject({ offset: 0, count: 4 });
    expect(placed(TWO, { head: 0 })).toMatchObject({ offset: 0, count: 4 });
  });

  it('give a line a color that no line beside it has where it begins', () => {
    const rows = placed(renumbered(randomCommits(2000, 7)));
    const last: number[] = [];
    const seen = new Set<number>();
    let begun = 0;
    for (let row = 0; row < rows.count; row++) {
      const [lane, line] = [rows.laneOf(row), rows.lineOf(row)];
      const color = rows.colorOf(line);
      if (!seen.has(line)) {
        begun += 1;
        expect([last[lane - 1], last[lane], last[lane + 1]]).not.toContain(
          color,
        );
        expect(color).toBeLessThan(LINE_COLOR_COUNT);
      }
      seen.add(line);
      last[lane] = color;
    }
    expect(begun).toBeGreaterThan(100);
  });
});
