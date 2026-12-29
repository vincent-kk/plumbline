// filid:contract AC-graph-view-opening
import { describe, expect, it } from 'vitest';
import { DETAILS_HEIGHT, ROW_HEIGHT } from '../constants/sizes';
import { detailsHeight } from '../lib/rows/detailsHeight';
import { openedScroll } from '../lib/rows/openedScroll';

const ROOM = ROW_HEIGHT + DETAILS_HEIGHT;
const LIST = { height: 600, details: DETAILS_HEIGHT };

describe('the row whose details open', () => {
  it('stays where it is when others close above it', () => {
    const [before, scrollTop] = [1_500, 1_300];
    const after = before - DETAILS_HEIGHT;
    const next = openedScroll({ ...LIST, scrollTop, before, after });
    expect(after - next).toBe(before - scrollTop);
  });

  it('gives way as far as its details need to be in sight', () => {
    const next = openedScroll({
      ...LIST,
      scrollTop: 0,
      before: 590,
      after: 590,
    });
    expect(590 - next + ROOM).toBe(LIST.height);
  });

  it('is never above the upper edge, however small the list is', () => {
    const at = { before: 400, after: 400, scrollTop: 300 };
    expect(openedScroll({ ...LIST, ...at, height: 100 })).toBe(400);
  });

  it('comes into sight from either side', () => {
    const above = { before: 100, after: 100, scrollTop: 900 };
    expect(openedScroll({ ...LIST, ...above })).toBe(100);
    const below = { before: 5_000, after: 5_000, scrollTop: 0 };
    expect(openedScroll({ ...LIST, ...below })).toBe(5_000 + ROOM - 600);
  });

  it('goes up as far as it can at the beginning of the graph', () => {
    const at = { before: 300, after: 300 - DETAILS_HEIGHT, scrollTop: 0 };
    expect(openedScroll({ ...LIST, ...at })).toBe(0);
  });

  it('gives higher details more room, which those of a narrow list are', () => {
    const [wide, narrow] = [621, 620].map(detailsHeight);
    expect(wide).toBe(DETAILS_HEIGHT);
    expect(narrow).toBeGreaterThan(DETAILS_HEIGHT + 4 * ROW_HEIGHT);
    const at = { before: 590, after: 590, scrollTop: 0 };
    const [less, more] = [wide, narrow].map((details = 0) =>
      openedScroll({ height: 600, ...at, details }),
    );
    expect((more ?? 0) - (less ?? 0)).toBe((narrow ?? 0) - (wide ?? 0));
  });
});
