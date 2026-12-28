// filid:contract AC-git-pool
import { describe, expect, it } from 'vitest';
import { createSemaphore } from '../lib/process/createSemaphore';
import { mostForOne, poolSize } from '../lib/process/poolSize';

describe('poolSize', () => {
  it.each([
    [12, undefined, 8],
    [4, undefined, 4],
    [12, 3, 3],
    [2, 6, 4],
    [2, 2, 2],
    [12, 0, 1],
    [2, undefined, 4],
    [0, undefined, 4],
    [12, Number.NaN, 8],
    [Number.NaN, undefined, 4],
  ])(
    'processors %d with setting %s gives %d slots',
    (processors, configured, expected) => {
      expect(poolSize(processors, configured)).toBe(expected);
    },
  );
});

describe('the part of one repository', () => {
  it.each([
    [8, 6],
    [7, 6],
    [4, 3],
    [3, 2],
    [2, 1],
    [1, 1],
  ])('is of %d slots %d', (size, most) => {
    expect(mostForOne(size)).toBe(most);
  });

  it('is all that it takes, and what waits behind it goes first', async () => {
    const slots = createSemaphore(3, 2);
    const got: string[] = [];
    const take = async (name: string, share = name, signal?: AbortSignal) => {
      const release = await slots.acquire(signal, share);
      got.push(release === undefined ? `${name} gave up` : name);
      return release ?? (() => undefined);
    };
    const first = await take('a1', 'a');
    const second = await take('a2', 'a');
    const third = take('a3', 'a');
    const other = await take('b');
    expect([got, slots.active]).toEqual([['a1', 'a2', 'b'], 3]);
    const abort = new AbortController();
    const late = take('c', 'c', abort.signal);
    const last = take('d');
    abort.abort();
    await late;
    // A slot is free, and still none for the first of those that wait.
    other();
    other();
    await last;
    expect(got.slice(3)).toEqual(['c gave up', 'd']);
    first();
    (await third)();
    second();
    (await last)();
    expect([got.at(-1), slots.active]).toEqual(['a3', 0]);
    // Nothing is left of a share that has given everything back.
    await take('a4', 'a');
    await take('a5', 'a');
    expect(slots.active).toBe(2);
  });
});
