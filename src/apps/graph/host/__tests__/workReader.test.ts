// filid:contract AC-graph-host-work
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createWorkReader } from '../lib/reading/createWorkReader';

describe('the count of what is not committed', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  /** A reader whose reads take so many milliseconds, with the seconds at which each began. */
  const setUp = (takes: number) => {
    const from = performance.now();
    const began: number[] = [];
    let running = 0;
    const reader = createWorkReader(async () => {
      running += 1;
      expect(running).toBe(1);
      // A timer of nothing at all takes a millisecond here.
      began.push(Math.round((performance.now() - from) / 100) / 10);
      await new Promise((done) => setTimeout(done, takes));
      running -= 1;
    });
    return { reader, began };
  };
  const pass = (seconds: number) => vi.advanceTimersByTimeAsync(seconds * 1000);

  it.each([
    // It took 0.7 s, so that 3.5 s without one follow.
    [700, 10, [0, 4.2, 8.4], 12.6],
    // Five times nearly nothing would be too often.
    [10, 5, [0, 0.5, 1, 1.5, 2, 2.6, 3.1, 3.6, 4.1, 4.6], 5.1],
  ])(
    'is done at once at first, and after one of %i ms as fits it for %i s, with one at the end',
    async (takes, seconds, expected, end) => {
      const { reader, began } = setUp(takes);
      for (let tenth = 0; tenth < seconds * 10; tenth++) {
        reader.ask();
        await pass(0.1);
      }
      expect(began).toEqual(expected);
      await pass(60);
      expect(began).toEqual([...expected, end]);
      reader.ask();
      await pass(0.1);
      expect(began).toHaveLength(expected.length + 2);
    },
  );

  it('is not done after it was given up', async () => {
    const { reader, began } = setUp(700);
    reader.ask();
    await pass(0.1);
    reader.ask();
    reader.rest();
    await pass(60);
    reader.ask();
    reader.rest();
    await pass(60);
    expect(began).toEqual([0]);
  });
});
