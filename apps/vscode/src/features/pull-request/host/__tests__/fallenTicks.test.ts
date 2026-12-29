// filid:contract AC-pr-review-fallen
import { describe, expect, it, vi } from 'vitest';
import { KEPT } from '../constants/kept';
import { createOwnWork } from '../lib/unsent/createOwnWork';
import type { OpenState, Place } from '../types/review';
import {
  changed,
  diffOf,
  FACTS,
  memoryFiles,
  openedOf,
  UPSTREAM,
  WORKTREE,
} from './helpers/reviewSetup';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const PATHS = ['a.txt', 'b.txt'];
const PLACE: Place = { ...UPSTREAM, worktree: WORKTREE };

describe('the ticks that fell since their files changed', () => {
  /** A pull request whose files have some content. */
  const openOf = (number: number, content: string) => {
    const files = PATHS.map((path) =>
      changed(path, { newId: content.repeat(40) }),
    );
    const viewed = new Map(PATHS.map((path) => [path, 'unviewed'] as const));
    return {
      ...{ number, place: PLACE, opened: openedOf(number, { viewed }) },
      diff: diffOf(files, { facts: { ...FACTS, number } }),
    } as unknown as OpenState & { opened: ReturnType<typeof openedOf> };
  };
  const setUp = () => {
    const nothing = () => undefined;
    const work = createOwnWork(
      ...([memoryFiles(), nothing, nothing, nothing] as const),
    );
    /** Ticks both files, which then change. */
    const fall = async (number: number) => {
      const before = openOf(number, 'c');
      await work.tick(before, PATHS, true);
      const after = openOf(number, 'd');
      await work.read(PLACE, after.opened);
      await work.settle(after);
      return after;
    };
    return { fall, work };
  };

  it('are told until the files are ticked again', async () => {
    const { fall, work } = setUp();
    const open = await fall(1);
    expect([...work.changed(open)]).toEqual(PATHS);
    await work.tick(open, ['a.txt'], true);
    expect([...work.changed(open)]).toEqual(['b.txt']);
    await work.tick(open, ['b.txt'], true);
    expect([...work.changed(open)]).toEqual([]);
  });

  it('are told of the last pull requests alone, and of none that has no such file any more', async () => {
    const { fall, work } = setUp();
    const opened: OpenState[] = [];
    for (let number = 1; number <= KEPT.fallen + 1; number += 1) {
      opened.push(await fall(number));
    }
    const [first, second, third] = opened.map((one) => work.changed(one).size);
    expect([first, second, third]).toEqual([0, 2, 2]);
    // One that is empty takes the place of none.
    const last = opened.at(-1);
    if (last !== undefined) {
      await work.tick(last, PATHS, true);
    }
    await fall(1000);
    expect(opened.slice(1, 3).map((one) => work.changed(one).size)).toEqual([
      ...[2, 2],
    ]);
    // What waits is not touched by that.
    expect(work.waiting(openOf(KEPT.fallen + 1, 'd')).ticks.size).toBe(2);
  });
});
