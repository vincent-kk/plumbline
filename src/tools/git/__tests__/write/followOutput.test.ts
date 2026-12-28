// filid:contract AC-git-write-output
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { followOutput } from '../../lib/write/process/followOutput';

describe('the files of a write', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());
  const setUp = () => {
    const calls: string[] = [];
    let isAlive = true;
    const file = (name: string) => ({
      fd: 0,
      trim: () => calls.push(`trim ${name}`),
      read: () => Buffer.from(name),
      lastLines: () => name,
      close: () => calls.push(`close ${name}`),
    });
    const files = { stdout: file('out'), stderr: file('err') };
    const set = vi.spyOn(globalThis, 'setInterval');
    const following = followOutput(files, () => isAlive);
    return {
      ...{ following, set },
      called: () => calls.splice(0),
      end: () => (isAlive = false),
    };
  };
  const TRIMMED = ['trim out', 'trim err'];
  const CLOSED = ['close out', 'close err'];

  it('are kept short while git runs, and closed with it', () => {
    const { called, end, following } = setUp();
    vi.advanceTimersByTime(200);
    expect(called()).toEqual([...TRIMMED, ...TRIMMED]);
    end();
    expect(following.end()).toEqual({
      ...{ stdout: Buffer.from('out'), stdoutLines: 'out', stderr: 'err' },
    });
    expect(called()).toEqual(CLOSED);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('are kept short while something that a hook left behind runs, which holds up nobody', () => {
    const { called, end, following, set } = setUp();
    following.end();
    vi.advanceTimersByTime(2_000);
    expect(called()).toEqual([...TRIMMED, ...TRIMMED]);
    expect(set.mock.results.at(-1)?.value.hasRef()).toBe(false);
    end();
    vi.advanceTimersByTime(1_000);
    expect(called()).toEqual(CLOSED);
    expect(vi.getTimerCount()).toBe(0);
  });
});
