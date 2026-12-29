// filid:contract AC-pr-diff-directive-reach
import { describe, expect, it } from 'vitest';
import { judgeChanges } from '../../lib/comments/compiler/judgeChanges';
import { comparisonOf } from '../helpers/comparisonOf';

const isDimmed = (base: string, head: string) => {
  const verdict = judgeChanges(comparisonOf('a.ts', base, head));
  return verdict.kind === 'judged' && verdict.isCommentsOnly;
};

describe('a directive further away', () => {
  it.each([
    ['one below', '// @ts-expect-error\n// a\n', '// b', '/* b */', '\nf();'],
    [
      'one above',
      '// a\n',
      '// b',
      '// c',
      '\n\n// eslint-disable-next-line a\nf();',
    ],
    [
      'one behind the code before',
      'g(); // c8 ignore next\n',
      '// a',
      '// b',
      '\nf();',
    ],
    [
      'one on the line before',
      '/* c8 ignore next */ g();\n',
      '// a',
      '// b',
      '\nf();',
    ],
    [
      'one on the line after',
      '',
      '// a',
      '// b',
      '\nf(); // eslint-disable-line',
    ],
  ])(
    'is looked for in all comments up to the code: %s',
    (_, start, old, present, end) => {
      expect(isDimmed(start + old + end, start + present + end)).toBe(false);
    },
  );

  it.each(['c8', 'v8', 'node:coverage'])(
    'counts lines that must not become more or less: %s',
    (tool) => {
      const file = (...lines: string[]) =>
        [`/* ${tool} ignore next 3 */`, 'f();', ...lines, ''].join('\n');
      const lines = ['g();', '// a', 'h();', '// b'];
      const [one, two, three, four] = lines as [string, string, string, string];
      expect(isDimmed(file(...lines), file(one, '// c', three, four))).toBe(
        false,
      );
      expect(isDimmed(file(...lines), file(one, three, four))).toBe(false);
      expect(isDimmed(file(...lines), file(one, two, three, '// c'))).toBe(
        true,
      );
      expect(
        isDimmed(file(...lines), file(one, two, '// c', three, four)),
      ).toBe(true);
      const all = file(...lines);
      expect(isDimmed(`// a\nk();\n${all}`, `// b\nk();\n${all}`)).toBe(true);
    },
  );
});
