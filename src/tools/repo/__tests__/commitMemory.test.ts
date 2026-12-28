// filid:contract AC-repo-commit-memory
import { describe, expect, it, vi } from 'vitest';
import {
  createCommitMemory,
  type CommitsInUse,
} from '../lib/commitMemory/createCommitMemory';

/** Is reached before anything goes at 23 commits, and 20 stay. */
const LIMIT = 20;
const names = (from: number, to: number) =>
  Array.from({ length: to - from }, (_, at) => `c${from + at}`);

describe('what is remembered of commits', () => {
  const setUp = (inUse?: () => Iterable<CommitsInUse>) => {
    const memory = createCommitMemory<string>({ inUse, limit: LIMIT });
    const fill = (place: string, commits: readonly string[]) =>
      commits.forEach((commit) => memory.set(place, commit, `${commit}!`));
    const left = (place: string, commits: readonly string[]) =>
      commits.filter((commit) => memory.has(place, commit));
    return { memory, fill, left };
  };

  it('loses what was used longest ago, some at a time', () => {
    const { memory, fill, left } = setUp();
    fill('a', names(0, 22));
    expect(left('a', names(0, 22))).toHaveLength(22);
    expect(memory.get('a', 'c0')).toBe('c0!');
    fill('a', ['c22']);
    expect(left('a', names(0, 23))).toEqual(['c0', ...names(4, 23)]);
    expect(memory.get('a', 'c1')).toBeUndefined();
  });

  it('is counted for all places together, and once for each commit', () => {
    const { fill, left } = setUp();
    fill('a', names(0, 11));
    fill('b', names(0, 11));
    fill('b', names(0, 11));
    fill('b', names(0, 11));
    expect(left('a', names(0, 11))).toHaveLength(11);
    fill('b', ['c11']);
    expect(left('a', names(0, 11))).toEqual(names(3, 11));
    expect(left('b', names(0, 12))).toHaveLength(12);
  });

  it('keeps what is in use, also when that alone is too much, and shrinks once it is not', () => {
    let used = names(0, 40);
    const { fill, left } = setUp(() => [{ place: 'a', commits: used }]);
    fill('a', used);
    fill('b', names(0, 10));
    expect(left('a', used)).toHaveLength(40);
    expect(left('b', names(0, 10)).length).toBeLessThan(10);
    used = [];
    fill('b', names(10, 20));
    expect(left('a', names(0, 40)).length).toBeLessThan(LIMIT);
    expect(left('b', names(10, 20))).toEqual(names(10, 20));
  });

  it('has its limit again once a place is forgotten that was too much', () => {
    let used = names(0, 40);
    const { memory, fill, left } = setUp(() => [{ place: 'a', commits: used }]);
    fill('a', used);
    used = [];
    memory.forget('a');
    fill('b', names(0, 30));
    expect(left('b', names(0, 30)).length).toBeLessThan(23);
  });

  it('is not looked through for each new commit while nothing can go', () => {
    let looks = 0;
    const commits = names(0, 200);
    const { fill } = setUp(() => {
      looks += 1;
      return [{ place: 'a', commits }];
    });
    fill('a', commits);
    expect(looks).toBeLessThanOrEqual(100);
  });

  it('keeps its order when all of a place change', () => {
    const { memory, fill, left } = setUp();
    fill('a', names(0, 2));
    fill('b', names(0, 20));
    memory.changeAll('a', (value) => `${value}?`);
    expect(memory.get('a', 'c1')).toBe('c1!?');
    fill('b', ['c20']);
    expect(left('a', names(0, 2))).toEqual(['c1']);
  });

  it('forgets some places, or all, and has room again', () => {
    const { memory, fill, left } = setUp();
    fill('a/1', names(0, 10));
    fill('a/2', names(0, 6));
    fill('b', names(0, 6));
    memory.forget('a/');
    expect(left('a/1', names(0, 10))).toEqual([]);
    expect(left('a/2', names(0, 6))).toEqual([]);
    fill('b', names(6, 22));
    expect(left('b', names(0, 22))).toHaveLength(22);
    memory.forget('');
    expect(left('b', names(0, 22))).toEqual([]);
    fill('b', names(0, 22));
    expect(left('b', names(0, 22))).toHaveLength(22);
  });

  it('is a question of memory, and takes no time to notice, for as many as a window keeps', () => {
    // It asks for those in use each time that it looks through all, which is what takes time.
    const inUse = vi.fn(() => []);
    const memory = createCommitMemory<number>({ inUse });
    for (let at = 0; at < 100_000; at++) {
      memory.set('a', `c${at}`, at);
    }
    expect(inUse.mock.calls.length).toBeLessThan(100);
    expect(memory.has('a', 'c77999')).toBe(false);
    expect(memory.has('a', 'c80000')).toBe(true);
  });
});
