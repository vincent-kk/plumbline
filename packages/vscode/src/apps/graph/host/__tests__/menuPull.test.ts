// filid:contract AC-graph-host-pulls
import { describe, expect, it, vi } from 'vitest';
import { fakePullRequests } from '#vscode/tools/pull-words/__tests__/helpers/fakePullRequests';
import {
  CIRCUMSTANCE_TRACES,
  GRADE_TRACES,
} from '#vscode/tools/pull-words/__tests__/helpers/pullTraces';
import { createMenuPull } from '../lib/pulls/createMenuPull';
import { knownPullOf } from '../lib/pulls/knownPullOf';
import type { HostMessage } from '../types/hostMessage';
import { idOf } from './helpers/piecesOf';

const WORKTREE = {
  ...{ root: '/r', gitDir: '/r/.git', commonDir: '/r/.git' },
  partialClone: false,
};
const [ONE, TWO] = [idOf(1), idOf(2)];
const URL = GRADE_TRACES.confirmed.url;

describe('the pull request of the commit whose menu is open', () => {
  const setUp = () => {
    const fake = fakePullRequests();
    const said: HostMessage[] = [];
    const pull = createMenuPull(
      ...([fake.pullRequests, WORKTREE, 'page'] as const),
      (message) => said.push(message),
    );
    return { ...{ fake, pull }, heard: () => said.splice(0) };
  };

  it('is told at once, and again only when something else is known', () => {
    const { fake, heard, pull } = setUp();
    pull.follow(3, ONE);
    const about = { kind: 'pull-request', request: 3 };
    expect(fake.calls).toEqual([['watch', 'page', ONE]]);
    expect(heard()).toEqual([{ ...about, pull: { kind: 'waiting' } }]);
    fake.changed(WORKTREE);
    expect(heard()).toEqual([]);
    fake.traces.set(ONE, GRADE_TRACES.confirmed);
    fake.changed({ ...WORKTREE, gitDir: '/other' });
    expect(heard()).toEqual([]);
    fake.changed(WORKTREE);
    fake.changed(WORKTREE);
    expect(heard()).toEqual([
      { ...about, pull: { kind: 'number', number: 12 } },
    ]);
  });

  it('is that of the last menu alone', () => {
    const { fake, heard, pull } = setUp();
    pull.follow(3, ONE);
    pull.follow(4, TWO);
    heard();
    fake.traces.set(ONE, GRADE_TRACES.confirmed);
    fake.changed(WORKTREE);
    expect(heard()).toEqual([]);
    expect([pull.lookUp(3), pull.lookUp(4)]).toEqual([false, true]);
    expect(fake.calls.at(-1)).toEqual(['ask', TWO]);
  });

  it('can be looked up again in the next menu after a press that failed', () => {
    const { fake, heard, pull } = setUp();
    fake.state.mayLookUp = false;
    pull.follow(3, ONE);
    pull.lookUp(3);
    fake.traces.set(ONE, CIRCUMSTANCE_TRACES.unreachable);
    fake.changed(WORKTREE);
    pull.follow(4, ONE);
    expect(heard()).toMatchObject([
      ...[{ pull: { kind: 'unasked' } }, { pull: { kind: 'unknown' } }],
      { request: 4, pull: { kind: 'unasked' } },
    ]);
  });

  it('is told of no more once the menu is closed, while its page can still be opened', () => {
    const { fake, heard, pull } = setUp();
    fake.traces.set(ONE, GRADE_TRACES.unconfirmed);
    pull.follow(3, ONE);
    const other = { ...GRADE_TRACES.confirmed, number: 34, url: 'https://b' };
    fake.traces.set(ONE, other);
    fake.changed(WORKTREE);
    pull.leave();
    pull.leave();
    expect(fake.calls.slice(1)).toEqual([['unwatch', 'page']]);
    heard();
    fake.traces.set(ONE, GRADE_TRACES.none);
    fake.changed(WORKTREE);
    expect(heard()).toEqual([]);
    // Each number that was seen leads to its own page.
    expect([12, 34, 5].map((number) => pull.urlOf(ONE, number))).toEqual([
      ...[URL, 'https://b', undefined],
    ]);
    expect(pull.urlOf(TWO, 12)).toBeUndefined();
    pull.follow(5, TWO);
    expect(pull.urlOf(ONE, 12)).toBeUndefined();
  });

  it('is not listened for any more once the page is closed', () => {
    const { fake } = setUp();
    const dispose = vi.fn();
    const pullRequests = {
      ...fake.pullRequests,
      onChange: () => ({ dispose }),
    };
    createMenuPull(pullRequests, WORKTREE, 'page', () => {}).dispose();
    expect(dispose).toHaveBeenCalledOnce();
  });
});

describe('what a menu can say', () => {
  it('opens a number with a page, whoever found it', () => {
    const { confirmed, none, open, unconfirmed } = GRADE_TRACES;
    const twelve = { kind: 'number', number: 12 };
    const looking = { ...unconfirmed, circumstance: 'looking-up' } as const;
    const all = [confirmed, open, unconfirmed, looking];
    expect(all.map((one) => knownPullOf(one, true))).toEqual(
      all.map(() => twelve),
    );
    expect(knownPullOf(none, true)).toEqual({ kind: 'none' });
    // Nobody knows yet of which repository the number is.
    const { url: _, ...placeless } = looking;
    expect(knownPullOf(placeless, true)).toEqual({ kind: 'waiting' });
  });

  it('waits for GitHub, or for the user who wants to be asked', () => {
    const kinds = [true, false].map((mayLookUp) => [
      knownPullOf(undefined, mayLookUp).kind,
      knownPullOf(CIRCUMSTANCE_TRACES['looking-up'], mayLookUp).kind,
      knownPullOf(CIRCUMSTANCE_TRACES['not-looked-up'], mayLookUp).kind,
    ]);
    expect(kinds).toEqual([
      ['waiting', 'waiting', 'unasked'],
      ['unasked', 'waiting', 'unasked'],
    ]);
  });

  it('gives every other circumstance with what a reason needs', () => {
    const { host } = CIRCUMSTANCE_TRACES['auth-required'];
    const denied = CIRCUMSTANCE_TRACES['auth-required'];
    expect(knownPullOf(denied, true, 'gh')).toEqual({
      ...{ kind: 'unknown', circumstance: 'auth-required', host },
      authSource: 'gh',
    });
    const limited = { ...CIRCUMSTANCE_TRACES.unreachable, limitedUntil: 9 };
    expect(knownPullOf(limited, true)).toMatchObject({ limitedUntil: 9 });
    // git failed before anybody could be asked.
    expect(knownPullOf({ isStored: false }, true)).toEqual({ kind: 'unknown' });
  });
});
