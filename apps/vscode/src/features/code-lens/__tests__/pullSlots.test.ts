// filid:contract AC-code-lens-pulls
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PullTrace } from '@plumbline/tools/pr-trace';
import { createPullSlots } from '../lib/pulls/createPullSlots';
import { pullSlot } from '../lib/pulls/pullSlot';
import { WORKTREE } from '#vscode/__tests__/helpers/fakeDependencies';
import { fakePullRequests } from '#vscode/tools/pull-words/__tests__/helpers/fakePullRequests';
import {
  CIRCUMSTANCE_TRACES,
  GRADE_TRACES,
} from '#vscode/tools/pull-words/__tests__/helpers/pullTraces';

const A = 'a'.repeat(40);
const B = 'b'.repeat(40);
const URI = 'file:///repo/a.txt';

describe('the pull request slot', () => {
  it('is there only with a number, and says what it opens and how sure that is', () => {
    const slots = Object.fromEntries(
      Object.entries({ ...GRADE_TRACES, ...CIRCUMSTANCE_TRACES })
        .map(([name, trace]) => [name, pullSlot(trace)] as const)
        .filter(([, slot]) => slot !== undefined),
    );
    expect(slots).toEqual({
      confirmed: {
        title: '$(git-merge)\xa0PR #12',
        tooltip: 'Open PR #12 · Confirmed',
        action: 'open',
      },
      unconfirmed: {
        title: '$(git-merge)\xa0PR #12',
        tooltip: 'Open PR #12 · Unconfirmed',
        action: 'open',
      },
      open: {
        title: '$(git-pull-request)\xa0PR #12',
        tooltip: 'Open PR #12 · Open',
        action: 'open',
      },
    });
    expect(pullSlot(undefined)).toBeUndefined();
  });

  it('asks again without a page, and is no button where that is pointless', () => {
    const paged = GRADE_TRACES.unconfirmed;
    const found = { ...paged, url: undefined };
    expect(pullSlot({ ...paged, circumstance: 'unreachable' })?.action).toBe(
      'open',
    );
    expect(pullSlot({ ...found, circumstance: 'unreachable' })).toMatchObject({
      tooltip: 'Look Up Pull Request · Unconfirmed',
      action: 'lookUp',
    });
    expect(pullSlot({ ...found, circumstance: 'looking-up' })).toEqual({
      title: '$(git-merge)\xa0PR #12',
      tooltip: 'Unconfirmed · Looking up on GitHub',
    });
  });
});

describe('the slots of the lenses', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const setup = () => {
    const pulls = fakePullRequests();
    const heard = { shown: 0, stale: 0 };
    const slots = createPullSlots(
      pulls,
      () => (heard.shown += 1),
      () => (heard.stale += 1),
    );
    /** Learns something about a commit, and lets `ms` pass. */
    const learn = (commit: string, trace: PullTrace, ms = 100) => {
      pulls.traces.set(commit, trace);
      pulls.changed(WORKTREE);
      vi.advanceTimersByTime(ms);
    };
    return { slots, heard, learn };
  };

  it('give their commits to be watched, each announced once', () => {
    const { slots, heard } = setup();
    const all = [{ start: 0, end: 99 }];
    expect(slots.commitsOf(URI, all)).toEqual([]);
    slots.show(URI, 0, WORKTREE, A, undefined);
    slots.show(URI, 0, WORKTREE, A, undefined);
    slots.show(URI, 90, WORKTREE, B, undefined);
    expect(slots.commitsOf(URI, all)).toEqual([A, B]);
    expect(heard.shown).toBe(2);
    slots.close(URI);
    expect(slots.commitsOf(URI, all)).toEqual([]);
  });

  it('give the commits of the given lines only, as they were drawn last', () => {
    const { slots, heard } = setup();
    slots.show(URI, 0, WORKTREE, A, undefined);
    slots.show(URI, 90, WORKTREE, B, undefined);
    const on = (start: number, end: number) =>
      slots.commitsOf(URI, [{ start, end }]);
    expect([on(0, 0), on(90, 95), on(80, 90)]).toEqual([[A], [B], [B]]);
    expect(on(1, 89)).toEqual([]);
    slots.show(URI, 0, WORKTREE, B, undefined);
    expect(on(0, 0)).toEqual([B]);
    expect(heard.shown).toBe(3);
  });

  it('leave out the line of a lens that has none any more, which is announced once', () => {
    const { slots, heard, learn } = setup();
    slots.show(URI, 0, WORKTREE, A, undefined);
    slots.hide(URI, 0);
    expect(slots.commitsOf(URI, [{ start: 0, end: 0 }])).toEqual([]);
    expect(heard.shown).toBe(2);
    slots.hide(URI, 0);
    slots.hide('file:///repo/b.txt', 0);
    expect(heard.shown).toBe(2);
    learn(A, GRADE_TRACES.confirmed);
    expect(heard.stale).toBe(0);
  });

  it('are drawn again once for answers that come together', () => {
    const { slots, heard, learn } = setup();
    slots.show(URI, 0, WORKTREE, A, undefined);
    slots.show(URI, 90, WORKTREE, B, undefined);
    learn(A, GRADE_TRACES.confirmed, 60);
    learn(B, GRADE_TRACES.open, 39);
    expect(heard.stale).toBe(0);
    vi.advanceTimersByTime(1);
    expect(heard.stale).toBe(1);
    vi.advanceTimersByTime(1000);
    expect(heard.stale).toBe(1);
    expect(slots.of(WORKTREE, A)?.title).toBe('$(git-merge)\xa0PR #12');
  });

  it('are drawn again once when a number was known before the lens', () => {
    const { slots, heard, learn } = setup();
    learn(A, GRADE_TRACES.confirmed);
    slots.show(URI, 0, WORKTREE, A, undefined);
    vi.advanceTimersByTime(100);
    expect(heard.stale).toBe(1);
    slots.show(URI, 0, WORKTREE, A, slots.of(WORKTREE, A));
    vi.advanceTimersByTime(1000);
    expect(heard.stale).toBe(1);
  });

  it('are not drawn again for a change no slot shows', () => {
    const { slots, heard, learn } = setup();
    slots.show(URI, 0, WORKTREE, A, undefined);
    learn(A, CIRCUMSTANCE_TRACES['looking-up']);
    learn(A, GRADE_TRACES.none);
    learn(B, GRADE_TRACES.confirmed);
    expect(heard.stale).toBe(0);
    learn(A, GRADE_TRACES.confirmed);
    learn(A, GRADE_TRACES.confirmed);
    expect(heard.stale).toBe(1);
  });

  it('are not drawn after the end', () => {
    const { slots, heard, learn } = setup();
    slots.show(URI, 0, WORKTREE, A, undefined);
    learn(A, GRADE_TRACES.confirmed, 0);
    learn(A, GRADE_TRACES.open, 0);
    slots.dispose();
    vi.advanceTimersByTime(100);
    expect(heard.stale).toBe(0);
    const idle = setup();
    idle.slots.show(URI, 0, WORKTREE, A, undefined);
    idle.slots.dispose();
    idle.learn(A, GRADE_TRACES.open);
    expect(idle.heard.stale).toBe(0);
  });
});
