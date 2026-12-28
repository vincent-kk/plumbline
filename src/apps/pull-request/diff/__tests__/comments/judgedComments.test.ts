// filid:contract AC-pr-diff-comments
import { describe, expect, it } from 'vitest';
import { judgeChanges } from '../../lib/comments/compiler/judgeChanges';
import { comparisonOf } from '../helpers/comparisonOf';

const judge = (base: string, head: string, name = 'a.ts') =>
  judgeChanges(comparisonOf(name, base, head));
const lines = (start: number, end: number) => ({ start, end });

describe('a change of comments alone', () => {
  it.each([
    ['its words', '// a\nf();', '// b\nf();', lines(0, 1), lines(0, 1)],
    ['one more', 'f();\ng();', 'f();\n// b\ng();', lines(1, 1), lines(1, 2)],
    ['one less', 'f();\n// b\n', 'f();\n', lines(1, 2), lines(1, 1)],
    [
      'a line of many',
      '/**\n * a\n */\nf();',
      '/**\n * b\n */\nf();',
      lines(1, 2),
      lines(1, 2),
    ],
    [
      'a line without a star',
      '/*\na\n*/\nf();',
      '/*\nb\nc\n*/\nf();',
      lines(1, 2),
      lines(1, 3),
    ],
    [
      'code that was one before',
      '// old();\nf();',
      'f();',
      lines(0, 1),
      lines(0, 0),
    ],
    ['an empty line', 'f();\ng();', 'f();\n\ng();', lines(1, 1), lines(1, 2)],
    [
      'the last line, which has no end',
      'f();\n// a',
      'f();\n// b',
      lines(1, 2),
      lines(1, 2),
    ],
  ])('is told by its lines: %s', (_, before, after, base, head) => {
    expect(judge(before, after)).toEqual({
      ...{ kind: 'judged', changes: [{ base, head }], isCommentsOnly: true },
    });
  });

  it('is told beside one of code, of which nothing is told', () => {
    expect(judge('// a\nf(1);\n\n// c\n', '// b\nf(2);\n\n// d\n')).toEqual({
      ...{ kind: 'judged', isCommentsOnly: false },
      changes: [{ base: lines(3, 4), head: lines(3, 4) }],
    });
  });

  it('is nothing in a file without a changed line', () => {
    expect(judge('f();', 'f();')).toMatchObject({ isCommentsOnly: false });
  });

  it('is one also below the line that names the program', () => {
    const first = '#!/usr/bin/env node\n';
    expect(judge(`${first}f();`, `${first}// a\nf();`, 'a.js')).toMatchObject({
      changes: [{ head: lines(1, 2) }],
      isCommentsOnly: true,
    });
    expect(judge(`${first}f();`, '// a\nf();', 'a.js')).toMatchObject({
      ...{ changes: [], isCommentsOnly: false },
    });
  });
});
