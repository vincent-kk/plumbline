// filid:contract AC-scripts-patterns
import { setImmediate as nextTurn } from 'node:timers/promises';
import { describe, expect, it } from 'vitest';
import { DEFAULT_SYNTAX } from '@plumbline/core/src/features/pull-request/diff/__tests__/helpers/defaultSyntax';
import {
  productPatterns,
  type ProductPattern,
} from './helpers/productPatterns';
import { slowText } from './helpers/slowText';

/** Each expression is timed against itself. All of them take 8 seconds on a quiet machine, and more than a minute on a busy one. */
const WAIT_MS = 180_000;

/**
 * Gives those that are slow, with their text. Between two of them the process has a turn: Vitest gives a worker up that
 * answers nothing for a minute.
 */
async function slowOf(patterns: readonly ProductPattern[]) {
  const slow: string[] = [];
  for (const { at, flags, source } of patterns) {
    await nextTurn();
    const text = slowText({ source, flags });
    if (text !== undefined) {
      slow.push(`${at} /${source}/${flags} by ${JSON.stringify(text)}`);
    }
  }
  return slow;
}

describe('the regular expressions of the product', () => {
  it(
    'take no longer than their text grows, whatever it repeats',
    async () => {
      const patterns = await productPatterns();
      expect(patterns.length).toBeGreaterThan(100);
      // One that is built of texts is among them.
      expect(patterns.map(({ at }) => at)).toContain(
        'packages/core/src/tools/cache-store/shard-store/lib/files/parseTempFileName.ts',
      );
      expect(await slowOf(patterns)).toEqual([]);
    },
    WAIT_MS,
  );

  it(
    'take no longer in the languages whose comments are known by default',
    async () => {
      const patterns = [...DEFAULT_SYNTAX].flatMap(([language, syntax]) => {
        const { keep = [], strings = [], unless = [] } = syntax;
        const looked = strings.flatMap(({ code, end, escape, start }) => [
          ...[start, end, escape, code?.[0]],
        ]);
        const all = [
          ...keep.map((source) => ({ source, flags: '' })),
          ...unless.map((source) => ({ source, flags: 'm' })),
          ...looked.flatMap((one) =>
            one === undefined
              ? []
              : [{ source: one.replaceAll('$1', ''), flags: 'gm' }],
          ),
        ];
        return all
          .filter(({ source }) => source !== '')
          .map((pattern) => ({ ...pattern, at: language }));
      });
      expect(await slowOf(patterns)).toEqual([]);
    },
    WAIT_MS,
  );

  it.each([
    ['ends with a run', /\/+$/, '/'],
    ['begins anywhere', /\b[a-z][a-z.]*:\/\//g, 'a.'],
    ['looks ahead of a run', /^[^/:]*@(?=[^/:]+:)/, '@'],
    ['repeats a repetition', /^(?:a+)+$/, 'a'],
  ])('are told as slow when one %s', (_, { source, flags }, text) => {
    expect(slowText({ source, flags })).toBe(text);
  });
});
