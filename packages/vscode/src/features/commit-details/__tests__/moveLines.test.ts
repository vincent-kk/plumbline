import { describe, expect, it } from 'vitest';
import { moveLines } from '../lib/history/moveLines';

/** Lines 10 to 14, and what an edit makes of them: `start`, `removed` and `inserted`. */
const after = (start: number, removed: number, inserted: number) => {
  const moved = moveLines(
    { line: 10, lastLine: 14 },
    { start, removed, inserted },
  );
  return moved && [moved.line, moved.lastLine];
};

describe('the lines of a function after an edit', () => {
  it.each([
    ['below them', [15, 3, 0], [10, 14]],
    ['above them', [2, 1, 4], [13, 17]],
    ['that puts lines right above the first', [10, 0, 2], [12, 16]],
    ['of one line inside', [12, 1, 1], [10, 14]],
    ['of the first line', [10, 1, 1], [10, 14]],
    ['that adds lines at the end', [14, 1, 3], [10, 16]],
    ['over the lines above and the first one', [8, 3, 3], [10, 14]],
    ['that joins the first line to the one above', [9, 2, 1], [9, 13]],
    ['that takes the first two and lines above away', [7, 5, 0], [7, 9]],
    ['over the last line and those below', [14, 3, 3], [10, 14]],
    ['that takes the last two and lines below away', [13, 6, 0], [10, 12]],
  ] as const)('are right after one %s', (_name, [start, was, is], expected) => {
    expect(after(start, was, is)).toEqual(expected);
  });

  it.each([
    ['deletes them', [10, 5, 0]],
    ['deletes them and lines around', [8, 9, 0]],
    ['replaces them', [10, 5, 5]],
    ['replaces the whole document', [0, 40, 42]],
  ] as const)('are nothing after one that %s', (_name, [start, was, is]) => {
    expect(after(start, was, is)).toBeUndefined();
  });

  it('are still there when all of a single line changed', () => {
    const one = { line: 3, lastLine: 3 };
    expect(moveLines(one, { start: 3, removed: 1, inserted: 2 })).toEqual({
      ...{ line: 3, lastLine: 4 },
    });
    expect(
      moveLines(one, { start: 3, removed: 1, inserted: 0 }),
    ).toBeUndefined();
  });
});
