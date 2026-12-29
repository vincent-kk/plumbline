// filid:contract AC-pr-diff-shared-jobs
import { describe, expect, it } from 'vitest';
import { createSharedJobs } from '../../lib/comments/createSharedJobs';

const forOne = (
  isBackground = false,
  signal = new AbortController().signal,
) => ({
  ...{ signal, isBackground },
});
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

/** Jobs whose work ends when the test says so. */
const setUp = (most: number) => {
  const jobs = createSharedJobs<string>(most);
  const begun: string[] = [];
  const ends = new Map<string, () => void>();
  const signals = new Map<string, AbortSignal>();
  const run = (key: string, waiting = forOne()) =>
    jobs.run(key, waiting, (signal) => {
      begun.push(key);
      signals.set(key, signal);
      return new Promise((resolve) => ends.set(key, () => resolve(`${key}!`)));
    });
  return { begun, run, signals, end: (key: string) => ends.get(key)?.() };
};

describe('work that several wait for', () => {
  it('is done once for all of them, and again for one that comes later', async () => {
    const { begun, end, run } = setUp(1);
    const both = [run('a'), run('a', forOne(true))];
    await settle();
    end('a');
    expect(await Promise.all(both)).toEqual(['a!', 'a!']);
    void run('a');
    await settle();
    expect(begun).toEqual(['a', 'a']);
  });

  it('goes on for the others when one cancels, and ends when all have', async () => {
    const { end, run, signals } = setUp(1);
    const [one, other] = [new AbortController(), new AbortController()];
    const first = run('a', forOne(false, one.signal));
    const second = run('a', forOne(false, other.signal));
    await settle();
    one.abort();
    expect(await first).toBeUndefined();
    expect(signals.get('a')?.aborted).toBe(false);
    end('a');
    expect(await second).toBe('a!');
    const last = new AbortController();
    const third = run('b', forOne(false, last.signal));
    await settle();
    last.abort();
    expect(await third).toBeUndefined();
    expect(signals.get('b')?.aborted).toBe(true);
  });

  it('is begun anew for one that comes after all have cancelled', async () => {
    const { begun, end, run } = setUp(1);
    const ends = new AbortController();
    void run('a', forOne(false, ends.signal));
    await settle();
    ends.abort();
    const later = run('a');
    await settle();
    expect(begun).toEqual(['a', 'a']);
    end('a');
    expect(await later).toBe('a!');
  });

  it('begins only so many at once in the background, and at once for the user', async () => {
    const { begun, end, run } = setUp(2);
    const all = ['a', 'b', 'c', 'd'].map((key) => run(key, forOne(true)));
    await settle();
    expect(begun).toEqual(['a', 'b']);
    // One that waited, and one that nobody asked for before.
    void run('d');
    void run('e');
    await settle();
    expect(begun).toEqual(['a', 'b', 'd', 'e']);
    ['a', 'b', 'd', 'e'].forEach(end);
    await settle();
    expect(begun).toEqual(['a', 'b', 'd', 'e', 'c']);
    end('c');
    expect(await Promise.all(all)).toEqual(['a!', 'b!', 'c!', 'd!']);
  });

  it('is not begun for one that has cancelled already', async () => {
    const { begun, end, run } = setUp(1);
    expect(await run('a', forOne(false, AbortSignal.abort()))).toBeUndefined();
    void run('b', forOne(true));
    const ends = new AbortController();
    void run('c', forOne(true, ends.signal));
    ends.abort();
    await settle();
    end('b');
    await settle();
    expect(begun).toEqual(['b']);
  });

  it('counts one once that the user began while it waited in the background', async () => {
    const { begun, end, run } = setUp(1);
    void run('a', forOne(true));
    void run('b', forOne(true));
    void run('b');
    await settle();
    ['a', 'b'].forEach(end);
    await settle();
    void run('c', forOne(true));
    await settle();
    expect(begun).toEqual(['a', 'b', 'c']);
  });
});
