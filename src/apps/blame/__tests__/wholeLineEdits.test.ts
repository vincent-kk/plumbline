import { describe, expect, it } from 'vitest';
import type { TextChange } from '../lib/edits/toLineEdits';
import { wholeLineEdits } from '../lib/edits/wholeLineEdits';

type Position = readonly [line: number, character: number];

const change = (from: Position, to: Position, text: string): TextChange => ({
  range: {
    start: { line: from[0], character: from[1] },
    end: { line: to[0], character: to[1] },
  },
  text,
});

/** The edits of changes, as `start`, `removed` and `inserted`, in a document that reads so after them. */
const editsOf = (changes: readonly TextChange[], after: string) =>
  wholeLineEdits(changes, (line) => after.split('\n')[line] ?? '').map(
    ({ inserted, removed, start }) => [start, removed, inserted],
  );

describe('edits by whole lines', () => {
  it('put lines below a line that ends where they were put in', () => {
    // As after Enter behind a function, and as lines that are moved to a place below another one.
    expect(editsOf([change([1, 1], [1, 1], '\n')], 'a\nb\n\nc')).toEqual([
      [2, 0, 1],
    ]);
    expect(
      editsOf([change([1, 1], [1, 1], '\r\nx\r\ny')], 'a\nb\nx\ny\nc'),
    ).toEqual([[2, 0, 2]]);
  });

  it('change a line that is broken in the middle or typed into', () => {
    expect(editsOf([change([1, 1], [1, 1], '\n')], 'a\nb\nb\nc')).toEqual([
      [1, 1, 2],
    ]);
    expect(editsOf([change([1, 1], [1, 1], 'x\n')], 'a\nbx\n\nc')).toEqual([
      [1, 1, 2],
    ]);
    expect(editsOf([change([1, 1], [1, 2], '\n')], 'a\nb\n\nc')).toEqual([
      [1, 1, 2],
    ]);
  });

  it('run from the end of a line up when several changes are on it', () => {
    // A line put in at the end of one that is also broken in its middle, as VS Code tells of it.
    const changes = [
      change([1, 2], [1, 2], '\n'),
      change([1, 1], [1, 1], '\nq'),
    ];
    expect(editsOf(changes, 'a\nb\nqc\n\nd')).toEqual([
      [2, 0, 1],
      [1, 1, 2],
    ]);
  });

  it('look at the right line when changes above move it, and run from the bottom up', () => {
    // A line goes from above another one to below it.
    const changes = [change([2, 1], [2, 1], '\nb'), change([1, 0], [2, 0], '')];
    expect(editsOf(changes, 'a\nc\nb\nd')).toEqual([
      [3, 0, 1],
      [1, 1, 0],
    ]);
  });
});
