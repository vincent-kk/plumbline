import { describe, expect, it } from 'vitest';
import { judgeGrowth } from '../lib/judgeGrowth';

const MB = 1024 * 1024;
/** Readings around 90 MB that go up and down by so many megabytes in all, the same in every run. */
const readings = (
  rounds: number,
  more: (round: number) => number,
  spread = 1,
) =>
  Array.from(
    { length: rounds },
    (_, round) =>
      90 * MB +
      more(round) +
      (((round * 7919) % 101) / 101 - 0.5) * spread * MB,
  );

describe('the growth of a memory', () => {
  it('is none where the readings only go up and down', () => {
    expect(judgeGrowth(readings(60, () => 0)).verdict).toBe('steady');
  });

  it('is told, with how much it is for a round', () => {
    const leak = judgeGrowth(readings(60, (round) => round * 100_000));
    expect(leak.verdict).toBe('grows');
    expect(Math.abs(leak.perRound - 100_000)).toBeLessThan(3 * leak.error);
  });

  it('is none of a cache that is full after the first rounds', () => {
    const filled = readings(60, (round) => Math.min(round, 15) * MB);
    expect(judgeGrowth(filled).verdict).toBe('steady');
  });

  it('is told apart from a cache that fills up later', () => {
    const filling = readings(60, (round) => Math.min(round, 35) * MB);
    expect(judgeGrowth(filling).verdict).toBe('fills');
  });

  it('is told although the memory fell for a while near the end, as when V8 drops code and makes it anew', () => {
    const fallen = readings(
      39,
      (round) => round * 100_000 - (round === 35 || round === 36 ? 2 * MB : 0),
      0.2,
    );
    expect(judgeGrowth(fallen).verdict).toBe('grows');
  });

  it('is not judged from a few rounds', () => {
    expect(judgeGrowth(readings(10, (round) => round * MB)).verdict).toBe(
      'too-short',
    );
  });
});
