// filid:contract AC-pr-diff-code-is-shown
import { describe, expect, it } from 'vitest';
import { judgeChanges } from '../../lib/comments/compiler/judgeChanges';
import { comparisonOf } from '../helpers/comparisonOf';

const judge = (name: string, base: string, head: string) =>
  judgeChanges(comparisonOf(name, base, head));

const NONE = { kind: 'judged', changes: [], isCommentsOnly: false };

describe('a change of code that looks like one of comments', () => {
  it.each([
    [
      'a block that is commented in',
      '/*\nfoo();\n*/\nbar();',
      'foo();\nbar();',
    ],
    ['one that is commented out', 'foo();\nbar();', '/*\nfoo();\n*/\nbar();'],
    ['code after a comment', '/* note */ go(1);', '/* note */ go(2);'],
    ['code after the end of one', '/*\n*/ let v = 1;', '/*\n*/ let v = 2;'],
    [
      'a generator',
      'const o = {\n  *items() { yield 1; }\n};',
      'const o = {\n  *items() { yield 2; }\n};',
    ],
    ['a product', 'const a = b\n  * c;', 'const a = b\n  * d;'],
    ['a template', 'const a = `\n// one\n`;', 'const a = `\n// two\n`;'],
    ['an empty line in one', 'const a = `\nx\n`;', 'const a = `\n\nx\n`;'],
    ['a string of two lines', "f('a\\\n// b');", "f('a\\\n// c');"],
    ['a comment behind code', 'f(); // a', 'f(); // b'],
    ['spaces in code', 'f( a );', 'f(a);'],
    ['a line less', 'f();\ng();', 'g();'],
    ['a line that a comment replaces', 'f();\ng();', '// f();\ng();'],
  ])('is none of these: %s', (_, base, head) => {
    expect(judge('a.ts', base, head)).toEqual(NONE);
  });

  it('is found also when all changes together leave the code as it is', () => {
    // Each of them alone would take `foo()` into a comment, or end one that is not there.
    const verdict = judge(
      'a.ts',
      '// one\n\n// two\nfoo();',
      '/* one\n\ntwo */\nfoo();',
    );
    expect(verdict).toEqual(NONE);
  });

  it('is none of these where only another change makes it code', () => {
    // The added line would be a comment in the old file.
    const verdict = judge(
      'a.ts',
      'f([\na,\nb,\n]);',
      'f([`\na,\n// c\nb,\n`]);',
    );
    expect(verdict).toEqual(NONE);
  });
});
