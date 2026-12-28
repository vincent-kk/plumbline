// filid:contract AC-git-error-text
import { describe, expect, it } from 'vitest';
import { createErrorText } from '../lib/process/createErrorText';

const LIMIT = 64 * 1024;
const textOf = (keeps: 'first' | 'last', ...chunks: string[]) => {
  const errors = createErrorText(keeps);
  chunks.forEach((chunk) => errors.add(Buffer.from(chunk)));
  return errors.text();
};
const LONG = 'x'.repeat(LIMIT);

describe('the error text of a call', () => {
  it.each(['first', 'last'] as const)(
    'is whole up to the limit, %s',
    (keeps) => {
      expect(textOf(keeps, 'a', 'b')).toBe('ab');
      expect(textOf(keeps, LONG)).toBe(LONG);
    },
  );

  it('keeps its whole first lines for a read', () => {
    expect(
      textOf('first', 'fatal: one\n', `https://u:p${LONG}`, 'late\n'),
    ).toBe('fatal: one\n');
  });

  it('keeps its whole last lines for a write', () => {
    expect(textOf('last', `https://u:p${LONG}`, '@h\nREASON\n')).toBe(
      'REASON\n',
    );
    expect(textOf('last', LONG, '9%\r10%\rREASON\n')).toBe('10%\rREASON\n');
  });

  it.each(['first', 'last'] as const)(
    'says so when all of it is one cut line, %s',
    (keeps) => {
      expect(textOf(keeps, LONG, 'secret')).toBe(
        '[one very long line, left out]\n',
      );
    },
  );

  it('does not break a letter', () => {
    const text = textOf('last', '한'.repeat(LIMIT), '\n글\n');
    expect(text).toBe('글\n');
  });
});
