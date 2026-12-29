// filid:contract AC-pr-diff-unsure
import { describe, expect, it } from 'vitest';
import { judgeChanges } from '../../lib/comments/compiler/judgeChanges';
import { comparisonOf } from '../helpers/comparisonOf';

const judge = (base: string, head: string, name = 'a.ts') =>
  judgeChanges(comparisonOf(name, base, head));

describe('a text that is not read for sure', () => {
  it('is not looked for with an error in the syntax of either side', () => {
    const none = { kind: 'not-judged', why: 'syntax' };
    expect(judge('// a\nf(', '// b\nf(')).toEqual(none);
    expect(judge('// a\nf();', '// b\nf(')).toEqual(none);
    // Two words of a merge that was not ended.
    expect(judge('// a\nf();', '<<<<<<< a\n// b\n')).toEqual(none);
  });

  it('is not looked for where git and VS Code count other lines', () => {
    const none = { kind: 'not-judged', why: 'syntax' };
    for (const end of ['\r', '\u2028', '\u2029']) {
      const start = `// a${end}f();\n`;
      expect(judge(`${start}// b`, `${start}// c`)).toEqual(none);
    }
    expect(judge('// a\r\nf();\r\n', '// b\r\nf();\r\n')).toMatchObject({
      isCommentsOnly: true,
    });
  });

  it.each([
    ['a comment as in HTML', 'f(a<!--b);'],
    ['a space that is none to an engine', 'f(\u200b);'],
    ['a line end that is none to an engine', 'f(\u0085);'],
    ['a name in a script that is an operator in a module', 'x = await /a/g;'],
    ['the same with another beginning', 'await /=/* 2 */ 3;'],
    ['a comment within the end of a tag', 'x = <p>a<//* b */p>;'],
  ])('is not looked for beside %s', (_, code) => {
    const none = { kind: 'not-judged', why: 'syntax' };
    expect(judge(`// a\n${code}`, `// b\n${code}`, 'a.tsx')).toEqual(none);
  });

  it('is looked for beside what only looks like these', () => {
    const code =
      "f('<!-- \u200b', a / b); // \u0085 <!--\nasync () => await (1) / 2;";
    expect(judge(`// a\n${code}`, `// b\n${code}`)).toMatchObject({
      isCommentsOnly: true,
    });
  });
});
