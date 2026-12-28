// filid:contract AC-repo-look
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createLook } from '../lib/watch/utils/createLook';

describe('a look at the files', () => {
  let looks: number[];
  /** How long one takes. */
  let takes: number;
  const began = () => performance.now();
  let start: number;
  beforeEach(() => {
    vi.useFakeTimers();
    looks = [];
    takes = 40;
    start = began();
  });
  afterEach(() => vi.useRealTimers());
  const create = () => {
    let running = 0;
    return createLook(async () => {
      looks.push(began() - start);
      expect((running += 1)).toBe(1);
      await new Promise((done) => setTimeout(done, takes));
      running -= 1;
    });
  };

  it('comes once for events that come together', async () => {
    const look = create();
    look.ask();
    await vi.advanceTimersByTimeAsync(30);
    look.ask();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(looks).toEqual([50]);
  });

  it('rests after a long run of events as it took, and misses the last of them not', async () => {
    const look = create();
    // As by a fetch of thousands of references in a terminal: an event each millisecond for ten seconds.
    for (let at = 0; at < 10_000; at += 1) {
      look.ask();
      await vi.advanceTimersByTimeAsync(1);
    }
    // One takes 40 ms, and there is none in the 200 ms after it.
    expect(looks.length).toBeLessThanOrEqual(10_000 / 240 + 1);
    expect(looks.length).toBeGreaterThan(38);
    const { length } = looks;
    look.ask();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(looks.length).toBeGreaterThan(length);
    expect(looks.at(-1)).toBeGreaterThanOrEqual(9_999);
    takes = 1;
    const last = looks.length;
    look.ask();
    await vi.advanceTimersByTimeAsync(60);
    expect(looks).toHaveLength(last + 1);
  });

  it('comes at once when it is needed, and after the one that runs', async () => {
    const look = create();
    look.ask();
    await vi.advanceTimersByTimeAsync(60);
    expect(looks).toEqual([50]);
    let isOver = false;
    void look.now().then(() => (isOver = true));
    await vi.advanceTimersByTimeAsync(20);
    expect([looks.length, isOver]).toEqual([1, false]);
    await vi.advanceTimersByTimeAsync(50);
    expect([looks, isOver]).toEqual([[50, 90], true]);
    // What was asked for before is in it.
    await vi.advanceTimersByTimeAsync(1_000);
    expect(looks).toHaveLength(2);
  });

  it('keeps nobody waiting for longer than a second when one was slow, as on a busy machine', async () => {
    takes = 3_000;
    const look = create();
    look.ask();
    await vi.advanceTimersByTimeAsync(3_050);
    look.ask();
    await vi.advanceTimersByTimeAsync(2_000);
    expect(looks).toEqual([50, 4_050]);
  });

  it('comes once more for what was heard while it ran', async () => {
    const look = create();
    look.ask();
    await vi.advanceTimersByTimeAsync(60);
    look.ask();
    look.ask();
    await vi.advanceTimersByTimeAsync(1_000);
    // It rests first for five times as long as it took.
    expect(looks).toEqual([50, 290]);
  });

  it('comes again after one that failed, and whoever waits for that goes on', async () => {
    const look = createLook(async () => {
      looks.push(began() - start);
      if (looks.length === 1) {
        throw new Error('the log is closed');
      }
    });
    await look.now();
    look.ask();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(looks).toEqual([0, 50]);
  });

  it('comes no more once it was disposed', async () => {
    const look = create();
    look.ask();
    look.dispose();
    look.ask();
    const unused = create();
    unused.dispose();
    unused.ask();
    await unused.now();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(looks).toEqual([]);
  });
});
