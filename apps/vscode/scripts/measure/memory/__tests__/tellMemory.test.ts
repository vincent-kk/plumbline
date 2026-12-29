import { describe, expect, it } from 'vitest';
import { tellMemory } from '../lib/tellMemory';
import type { Reading } from '../types';

const KB = 1024;
/** Readings of which the heap goes up and down by 800 KB and grows by so much for each round. */
const readings = (rounds: number, growth: number): readonly Reading[] =>
  Array.from({ length: rounds }, (_, round) => ({
    ...{ round, seconds: round },
    memory: {
      heap: 50_000 * KB + round * growth + (round % 2) * 800 * KB,
      ...{ outside: KB, process: KB, pages: KB, drawing: KB },
    },
    counts: {},
  }));
const endOf = (all: readonly Reading[]) => tellMemory(all).end;

describe('what is told of the memory', () => {
  it('ends with how much could grow without being noticed', () => {
    const [, round = '', hour = ''] =
      /^MEMORY_OK heap: no more than (\d+) KB a round, ([\d.]+) MB an hour; outside: no more than 0 KB a round, 0\.0 MB an hour; pages: /.exec(
        endOf(readings(39, 0)),
      ) ?? [];
    expect(Number(round)).toBeGreaterThan(0);
    expect(Number(round)).toBeLessThan(100);
    expect(Number(hour)).toBeCloseTo((Number(round) * 6) / KB, 0);
  });

  it('ends with what grows', () => {
    expect(endOf(readings(39, 100 * KB))).toBe('MEMORY_GROWS heap');
  });

  it('ends without a word of the memory after too few rounds', () => {
    expect(endOf(readings(5, 0))).toBe(
      'MEMORY_TOO_SHORT 5 rounds only show that everything runs',
    );
  });
});
