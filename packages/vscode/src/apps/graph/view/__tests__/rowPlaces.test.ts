// filid:contract AC-graph-view-places
import { describe, expect, it } from 'vitest';
import { ROW_HEIGHT, ROWS_BESIDE } from '../constants/sizes';
import { drawnRange } from '../lib/rows/drawnRange';
import { firstScroll } from '../lib/rows/firstScroll';
import { rowAt } from '../lib/rows/rowAt';
import { rowTop } from '../lib/rows/rowTop';

const GAP = { after: 4, height: 240 };
const NONE = { from: 0, to: 0 };
const HEIGHT = 10 * ROW_HEIGHT;
const at = (row: number, height = HEIGHT) => ({
  ...{ scrollTop: row * ROW_HEIGHT, height },
});

describe('the place of a row', () => {
  it('is lower by the room under an earlier one', () => {
    expect(rowTop(4, GAP)).toBe(4 * ROW_HEIGHT);
    expect(rowTop(5, GAP)).toBe(5 * ROW_HEIGHT + 240);
    expect(rowTop(5)).toBe(5 * ROW_HEIGHT);
  });

  it('is found again by its height', () => {
    for (const row of [0, 4, 5, 6, 100]) {
      expect(rowAt(rowTop(row, GAP), GAP)).toBe(row);
      expect(rowAt(rowTop(row, GAP) + ROW_HEIGHT - 1, GAP)).toBe(row);
      expect(rowAt(rowTop(row))).toBe(row);
    }
  });

  it('is that of the row above within the room', () => {
    expect(rowAt(5 * ROW_HEIGHT + 1, GAP)).toBe(4);
    expect(rowAt(5 * ROW_HEIGHT + 239, GAP)).toBe(4);
  });
});

describe('the rows that are drawn', () => {
  it('are those in sight and some beside them', () => {
    expect(drawnRange(at(100), 1000, NONE)).toEqual({
      from: 100 - ROWS_BESIDE,
      to: 111 + ROWS_BESIDE,
    });
  });

  it('end where the graph does', () => {
    expect(drawnRange(at(0), 1000, NONE).from).toBe(0);
    expect(drawnRange(at(0), 7, NONE)).toEqual({ from: 0, to: 7 });
    expect(drawnRange(at(50), 7, NONE)).toEqual({ from: 7, to: 7 });
  });

  it('stay the same after a short scroll and change after a long one', () => {
    const drawn = drawnRange(at(100), 1000, NONE);
    expect(drawnRange(at(110), 1000, drawn)).toBe(drawn);
    expect(drawnRange(at(130), 1000, drawn)).not.toBe(drawn);
    expect(drawnRange(at(70), 1000, drawn)).not.toBe(drawn);
  });

  it('grow when more rows come that would be in sight', () => {
    const drawn = drawnRange(at(0), 5, NONE);
    expect(drawnRange(at(0), 500, drawn).to).toBe(11 + ROWS_BESIDE);
  });
});

describe('the first place of a graph', () => {
  it('is its top while `HEAD` is in sight there', () => {
    expect(firstScroll(0, HEIGHT)).toBe(0);
    expect(firstScroll(9, HEIGHT)).toBe(0);
  });

  it('has `HEAD` in sight when it lies further down', () => {
    for (const row of [10, 11, 5000]) {
      const top = firstScroll(row, HEIGHT);
      expect(top).toBeGreaterThan(0);
      expect(row * ROW_HEIGHT).toBeGreaterThanOrEqual(top);
      expect((row + 1) * ROW_HEIGHT).toBeLessThanOrEqual(top + HEIGHT);
    }
  });
});
