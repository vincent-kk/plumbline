// filid:contract AC-pr-view-lists
import { describe, expect, it } from 'vitest';
import { keyMove } from '../lib/model/rows/keyMove';
import { rowsInSight } from '../lib/model/rows/rowsInSight';

const NONE = { from: 0, to: 0 };

describe('the rows that are drawn', () => {
  it('are those in sight and some beside them, and never more than there are', () => {
    // 240 pixels show ten rows.
    expect(rowsInSight({ top: 0, height: 240 }, 6000, NONE)).toEqual({
      ...{ from: 0, to: 34 },
    });
    expect(rowsInSight({ top: 24_000, height: 240 }, 6000, NONE)).toEqual({
      ...{ from: 976, to: 1034 },
    });
    expect(rowsInSight({ top: 143_760, height: 240 }, 6000, NONE)).toEqual({
      ...{ from: 5966, to: 6000 },
    });
    expect(rowsInSight({ top: 0, height: 240 }, 3, NONE)).toEqual({
      ...{ from: 0, to: 3 },
    });
    expect(rowsInSight({ top: 0, height: 240 }, 0, NONE)).toEqual(NONE);
  });

  it('are looked for also when none was drawn and none is near', () => {
    // Ten rows below the last one, where eight beside those in sight would be none.
    const none = { from: 60, to: 60 };
    expect(rowsInSight({ top: 1_680, height: 240 }, 60, none)).toEqual({
      ...{ from: 46, to: 60 },
    });
  });

  it('count from the first row when something stands above it', () => {
    // A sentence of 48 pixels leaves eight rows in sight.
    expect(rowsInSight({ top: -48, height: 240 }, 6000, NONE)).toEqual({
      ...{ from: 0, to: 32 },
    });
  });

  it('stay the same ones while a short scroll leaves enough of them', () => {
    const drawn = rowsInSight({ top: 24_000, height: 240 }, 6000, NONE);
    const after = (top: number) =>
      rowsInSight({ top, height: 240 }, 6000, drawn);
    expect(after(24_000 + 16 * 24)).toBe(drawn);
    expect(after(24_000 - 16 * 24)).toBe(drawn);
    expect(after(24_000 + 17 * 24)).toEqual({ from: 993, to: 1051 });
    expect(after(24_000 - 17 * 24)).toEqual({ from: 959, to: 1017 });
  });

  it('are others once the list has fewer', () => {
    const drawn = { from: 976, to: 1034 };
    expect(rowsInSight({ top: 0, height: 240 }, 20, drawn)).toEqual({
      ...{ from: 0, to: 20 },
    });
  });
});

describe('a key in a list', () => {
  // src > lib > a.ts, b.ts; docs, which is folded; c.ts
  const rows = [
    ...[
      { level: 1, isOpen: true },
      { level: 2, isOpen: true },
    ],
    ...[{ level: 3 }, { level: 3 }, { level: 1, isOpen: false }, { level: 1 }],
  ];
  const move = (key: string, at: number) => keyMove(key, rows, at);

  it('goes to the row beside, the first and the last one, and not beyond', () => {
    expect([move('ArrowDown', 1), move('ArrowUp', 1)]).toEqual([2, 0]);
    expect([move('ArrowDown', 5), move('ArrowUp', 0)]).toEqual([5, 0]);
    expect([move('Home', 3), move('End', 3)]).toEqual([0, 5]);
  });

  it('folds and unfolds a folder, goes into it, and from a row to its folder', () => {
    expect(move('ArrowLeft', 1)).toBe('press');
    expect(move('ArrowRight', 4)).toBe('press');
    expect(move('ArrowRight', 1)).toBe(2);
    expect(move('ArrowLeft', 3)).toBe(1);
    expect([move('ArrowLeft', 4), move('ArrowLeft', 5)]).toEqual([
      ...[undefined, undefined],
    ]);
    expect(move('ArrowRight', 3)).toBeUndefined();
  });

  it('presses a row by Enter, and leaves every other key to the page', () => {
    expect(move('Enter', 2)).toBe('press');
    expect([move('Tab', 2), move(' ', 2), move('a', 2)]).toEqual([
      ...[undefined, undefined, undefined],
    ]);
  });

  it('knows no folder in a list without levels', () => {
    const flat = [{ level: 0 }, { level: 0 }];
    expect(keyMove('ArrowLeft', flat, 1)).toBeUndefined();
    expect(keyMove('ArrowDown', flat, 0)).toBe(1);
  });
});
