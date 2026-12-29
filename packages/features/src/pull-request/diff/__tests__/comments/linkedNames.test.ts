// filid:contract AC-pr-diff-linked-names
import { describe, expect, it } from 'vitest';
import { judgeChanges } from '../../lib/comments/compiler/judgeChanges';
import { comparisonOf } from '../helpers/comparisonOf';

const isTold = (name: string, base: string, head: string) => {
  const [old, present] = [base, head].map(
    (one) => `g();\n/** ${one} */\nf();\n`,
  );
  const verdict = judgeChanges(comparisonOf(name, old!, present!));
  return verdict.kind === 'judged' && verdict.isCommentsOnly;
};

describe('the names that comments link to, each of which uses an import', () => {
  it.each([
    ['one less', 'See {@link A}.', 'See A.'],
    ['another', 'See {@link A}.', 'See {@link B}.'],
    ['a part of one', '{@linkcode A.b}', '{@linkcode A.c}'],
    ['one in plain letters', '{@linkplain A}', ''],
    ['one of a tag', '@see A', '@see B'],
    ['one that a tag had', '@see A', '{@link A}'],
    ['one that another tag has', '@param a {@link A}', '@returns {@link A}'],
    [
      'one in another list',
      '@param a {@link A}',
      '@overload\n * @param a {@link A}',
    ],
    [
      'one that went to another tag',
      '@param a {@link A}\n * @returns b',
      '@param a\n * @returns b {@link A}',
    ],
    ['one within a tag', '@param a {@link A}', '@param a A'],
  ])('are code: %s', (_, base, head) => {
    expect(isTold('a.ts', base, head)).toBe(false);
    expect(isTold('a.js', base, head)).toBe(false);
  });

  it('are code when the comment around them becomes one with another', () => {
    const [base, head] = [['*/', '/**'], []].map((between) =>
      ['@callback B', ...between, '@param {object} a {@link A}'].join('\n'),
    );
    expect(isTold('a.ts', base!, head!)).toBe(false);
    expect(isTold('a.js', base!, head!)).toBe(false);
  });

  it('may have other words around them', () => {
    const [base, head] = ['Old {@link A} words.', 'New {@link A more}.'];
    expect(isTold('a.ts', base, head)).toBe(true);
    expect(isTold('a.js', base, head)).toBe(true);
  });
});
