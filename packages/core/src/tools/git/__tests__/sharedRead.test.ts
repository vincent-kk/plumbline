// filid:contract AC-git-shared
import { describe, expect, it } from 'vitest';
import { createSharedRead } from '../lib/shared/createSharedRead';

const CANCELLED = { ok: false, error: { kind: 'cancelled' } };

describe('a read that several wait for', () => {
  const setup = () => {
    let answer: (value: string) => void = () => undefined;
    let ended: AbortSignal | undefined;
    const given = { up: 0 };
    const read = createSharedRead<string>(
      (signal) => {
        ended = signal;
        return new Promise((done) => {
          answer = (value) => done({ ok: true, value });
        });
      },
      () => (given.up += 1),
    );
    return {
      ...{ given, read },
      answer: (value: string) => answer(value),
      ended: () => ended,
    };
  };

  it('goes on for the others when one gives up, and ends with the last', async () => {
    const { answer, ended, given, read } = setup();
    const [one, two] = [new AbortController(), new AbortController()];
    const first = read.wait(one.signal);
    const second = read.wait(two.signal);
    one.abort();
    expect(await first).toEqual(CANCELLED);
    expect([ended()?.aborted, given.up]).toEqual([false, 0]);
    two.abort();
    expect(await second).toEqual(CANCELLED);
    expect([ended()?.aborted, given.up]).toEqual([true, 1]);
    answer('late');
  });

  it('is there for those who come later, also without a signal', async () => {
    const { answer, ended, read } = setup();
    const gone = new AbortController();
    const first = read.wait();
    const second = read.wait(gone.signal);
    gone.abort();
    await second;
    answer('one');
    expect(await first).toEqual({ ok: true, value: 'one' });
    expect(await read.wait(new AbortController().signal)).toEqual({
      ...{ ok: true, value: 'one' },
    });
    expect(ended()?.aborted).toBe(false);
  });

  it('gives a defect to everyone', async () => {
    const read = createSharedRead(
      async () => {
        throw new Error('defect');
      },
      () => undefined,
    );
    const { signal } = new AbortController();
    await expect(read.wait(signal)).rejects.toThrow('defect');
    await expect(read.wait()).rejects.toThrow('defect');
  });
});
