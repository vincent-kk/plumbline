// filid:contract AC-pr-review-branch
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import { resetHost } from '#vscode/__tests__/helpers/fakeVscode';
import type { OpenedPull } from '@plumbline/core/tools/github';
import type { CheckedOut, RepoWorktree } from '@plumbline/core/tools/repo';
import type {
  Checkout,
  CheckoutEnd,
  CheckoutTarget,
  PlaceBefore,
} from '../types/checkout';
import type { ReviewDependencies } from '../types/reviewDependencies';
import { FACTS, HEAD, openedOf, reviewSetup } from './helpers/reviewSetup';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const MAIN: CheckedOut = { kind: 'branch', name: 'main' };
const WORK: CheckedOut = { kind: 'branch', name: 'work' };
const settled = () => new Promise((done) => setTimeout(done));

/** A reviewer that reads number 2, whose branch is `work`, over a worktree that is only made up. */
const setUp = async (
  here: CheckedOut | undefined,
  pull: Partial<OpenedPull> = {},
  replaced: Partial<ReviewDependencies> = {},
) => {
  const git = {
    here,
    /** What the next press comes to, and what it is waited for. */
    end: { kind: 'done' } as CheckoutEnd,
    answer: undefined as Promise<void> | undefined,
    before: undefined as PlaceBefore | undefined,
    watched: [] as string[],
    went: [] as CheckoutTarget[],
    signal: undefined as AbortSignal | undefined,
  };
  const clock = { now: 0 };
  let changed = () => {};
  const checkout: Checkout = {
    read: async () => ({ ok: true, value: git.here }),
    has: async () => false,
    watch: ({ root }: RepoWorktree, on) => {
      git.watched.push(`begin ${root}`);
      changed = on;
      return { dispose: () => git.watched.push(`end ${root}`) };
    },
    go: async (_wt, target, signal) => {
      git.went.push(target);
      git.signal = signal;
      await git.answer;
      if (git.end.kind === 'done') {
        git.here =
          target.kind === 'back'
            ? target.to
            : { kind: 'branch', name: target.name };
      }
      return git.end;
    },
    before: () => git.before,
    keepBefore: (_wt, place) => void (git.before = place),
  };
  const made = reviewSetup({
    checkout,
    nowSeconds: () => clock.now,
    openedPull: async (_repository, number) => ({
      ok: true,
      value: openedOf(number, pull),
    }),
    ...replaced,
  });
  await made.read();
  await settled();
  const branch = () => {
    const { button, isSwitching, told } = made.told('branch') ?? {};
    return { button, isSwitching, told: told?.text };
  };
  return {
    ...{ ...made, branch, clock, git },
    button: () => branch().button,
    switchTo: () => made.press({ kind: 'branch', number: 2, act: 'switch' }),
    goBack: () => made.press({ kind: 'branch', number: 2, act: 'back' }),
    stop: () => made.press({ kind: 'branch', number: 2, act: 'stop' }),
    /** Somebody checks something out in a terminal. */
    checkOut: async (now: CheckedOut) => {
      git.here = now;
      changed();
      await settled();
    },
  };
};

describe('the button for the branch of a pull request', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    resetHost();
  });

  it('switches to it, and back to what was before', async () => {
    const { button, git, goBack, switchTo } = await setUp(MAIN);
    expect(button()).toEqual({ act: 'switch', to: 'work' });
    await switchTo();
    expect(git.went).toMatchObject([
      { kind: 'branch', name: 'work', pull: { remote: 'upstream' } },
    ]);
    expect(button()).toEqual({ act: 'back', to: 'main', on: 'work' });
    await goBack();
    expect(git.went.at(-1)).toEqual({ kind: 'back', to: MAIN });
    expect(button()).toEqual({ act: 'switch', to: 'work' });
    expect(git.before).toBeUndefined();
  });

  it('goes back to a commit where no branch was checked out, and names it shortly', async () => {
    const { button, git, goBack, switchTo } = await setUp({
      ...{ kind: 'commit', id: 'f'.repeat(40) },
    });
    await switchTo();
    expect(button()).toEqual({
      ...{ act: 'back', to: 'fffffff', on: 'work' },
      isCommit: true,
    });
    await goBack();
    expect(git.here).toEqual({ kind: 'commit', id: 'f'.repeat(40) });
  });

  it('stops a wait for the remote by another press, but not by a double one, and says nothing of it', async () => {
    const { branch, clock, git, stop, switchTo } = await setUp(MAIN);
    await stop();
    const answer = Promise.withResolvers<void>();
    git.answer = answer.promise;
    const press = switchTo();
    await settled();
    clock.now += 0.2;
    await stop();
    expect(git.signal?.aborted).toBe(false);
    clock.now += 1;
    await stop();
    expect(git.signal?.aborted).toBe(true);
    git.end = { kind: 'not-fetched', failure: { kind: 'cancelled' } };
    answer.resolve();
    await press;
    expect(branch()).toEqual({
      ...{ button: { act: 'switch', to: 'work' }, isSwitching: false },
      told: undefined,
    });
  });

  it('is named by where it goes while it switches, also on the page of another pull request, and hears no press of a page before', async () => {
    const { branch, clock, git, press, switchTo } = await setUp(
      ...([MAIN, {}] as const),
      {
        openedPull: async (_repository, number) => ({
          ok: true,
          value: openedOf(number, { branch: `work-${number}` }),
        }),
      },
    );
    const answer = Promise.withResolvers<void>();
    git.answer = answer.promise;
    const switching = switchTo();
    await press({ kind: 'back' });
    await press({ kind: 'start', number: 1 });
    await settled();
    expect(branch()).toMatchObject({
      ...{ button: { act: 'switch', to: 'work-2' }, isSwitching: true },
    });
    clock.now += 1;
    await press({ kind: 'branch', number: 2, act: 'stop' });
    expect(git.signal?.aborted).toBe(false);
    answer.resolve();
    await switching;
    expect(branch()).toMatchObject({
      ...{ button: { act: 'switch', to: 'work-1' }, isSwitching: false },
    });
    await switchTo();
    expect(git.went).toHaveLength(1);
  });

  it('knows where it went although the page was left meanwhile and no watch tells of it', async () => {
    const { branch, git, press, switchTo } = await setUp(MAIN);
    const answer = Promise.withResolvers<void>();
    git.answer = answer.promise;
    const switching = switchTo();
    await press({ kind: 'back' });
    await press({ kind: 'start', number: 2 });
    await settled();
    answer.resolve();
    await switching;
    expect(branch()).toMatchObject({
      ...{ button: { act: 'back', to: 'main', on: 'work' } },
      isSwitching: false,
    });
  });

  it('ends a wait with the reviewer', async () => {
    const { git, reviewer, switchTo } = await setUp(MAIN);
    git.answer = new Promise(() => undefined);
    void switchTo();
    await settled();
    reviewer.dispose();
    expect(git.signal?.aborted).toBe(true);
  });

  it('goes back to where the user is at the press, also when no watch told of it', async () => {
    const { button, git, switchTo } = await setUp(MAIN);
    git.here = { kind: 'branch', name: 'hotfix' };
    await switchTo();
    expect(button()).toEqual({ act: 'back', to: 'hotfix', on: 'work' });
  });

  it('knows no way back to the branch that it is on', async () => {
    const { button, git, switchTo } = await setUp({
      ...{ kind: 'branch', name: 'other' },
    });
    git.before = { on: 'other', from: WORK };
    await switchTo();
    expect(button()).toEqual({ act: 'none', on: 'work' });
  });

  it('forgets the way back once the user went elsewhere by another way, but not in a rebase', async () => {
    const { button, checkOut, switchTo } = await setUp(MAIN);
    await switchTo();
    await checkOut({ kind: 'commit', id: HEAD });
    await checkOut(WORK);
    expect(button()).toEqual({ act: 'back', to: 'main', on: 'work' });
    await checkOut({ kind: 'branch', name: 'dev' });
    await checkOut(WORK);
    expect(button()).toEqual({ act: 'none', on: 'work' });
  });

  it('offers no way back any more to a branch that is gone', async () => {
    const { branch, git, goBack, switchTo } = await setUp(MAIN);
    await switchTo();
    git.end = { kind: 'refused', reason: 'not-found' };
    await goBack();
    expect(branch()).toEqual({
      ...{ button: { act: 'none', on: 'work' }, isSwitching: false },
      told: 'Not switched. The branch is no longer there.',
    });
  });

  it('goes on from the branch of another pull request, and back to where the user came from', async () => {
    const { button, git, switchTo } = await setUp({
      ...{ kind: 'branch', name: 'other' },
    });
    git.before = { on: 'other', from: MAIN };
    await switchTo();
    expect(git.before).toEqual({ on: 'work', from: MAIN });
    expect(button()).toEqual({ act: 'back', to: 'main', on: 'work' });
  });

  it.each<[string, Partial<OpenedPull>]>([
    ['is in a fork', { isFromFork: true }],
    ['was deleted', { isBranchGone: true }],
  ])('has a branch of its own by the number when that %s', async (_, pull) => {
    const { button, git, switchTo } = await setUp(MAIN, pull);
    expect(button()).toEqual({ act: 'switch', to: 'pr/2' });
    await switchTo();
    expect(git.went).toMatchObject([
      {
        ...{ kind: 'pull', name: 'pr/2', facts: { head: FACTS.head } },
        pull: { number: 2, remote: 'upstream', wt: { root: '/repo' } },
      },
    ]);
    expect(button()).toEqual({ act: 'back', to: 'main', on: 'pr/2' });
  });

  it.each<[CheckedOut, Partial<OpenedPull>, 'none' | 'switch']>([
    [WORK, {}, 'none'],
    [
      { ...WORK, name: 'mine', follows: 'refs/remotes/upstream/work' },
      {},
      'none',
    ],
    [
      { ...WORK, name: 'mine', follows: 'refs/remotes/origin/work' },
      {},
      'switch',
    ],
    // It only has the name of the one that is looked for.
    [{ ...WORK, follows: 'refs/remotes/origin/work' }, {}, 'switch'],
    [{ ...WORK, follows: 'refs/remotes/upstream/main' }, {}, 'none'],
    // It was deleted on GitHub only.
    [WORK, { isBranchGone: true }, 'none'],
    [{ ...WORK, name: 'pr/2' }, { isBranchGone: true }, 'none'],
    // The one of a fork is another branch, whatever its name is.
    [WORK, { isFromFork: true }, 'switch'],
    [{ ...WORK, name: 'pr/2' }, { isFromFork: true }, 'none'],
    [{ kind: 'commit', id: HEAD }, {}, 'switch'],
  ])('knows by %o and %o whether it is there: %s', async (here, pull, act) => {
    const { button } = await setUp(here, pull);
    expect(button()).toMatchObject({ act });
    if (act === 'none' && here.kind === 'branch') {
      expect(button()).toEqual({ act: 'none', on: here.name });
    }
  });

  it('is none while nothing is known', async () => {
    const { branch, git, switchTo } = await setUp(undefined);
    expect(branch()).toEqual({ isSwitching: false });
    await switchTo();
    expect(git.went).toEqual([]);
  });

  it('follows what is checked out elsewhere, from when the files are shown until they are not', async () => {
    const { button, checkOut, git, press } = await setUp(MAIN);
    expect(git.watched).toEqual(['begin /repo']);
    await checkOut(WORK);
    expect(button()).toEqual({ act: 'none', on: 'work' });
    await checkOut(MAIN);
    expect(button()).toEqual({ act: 'switch', to: 'work' });
    await press({ kind: 'back' });
    expect(git.watched).toEqual(['begin /repo', 'end /repo']);
    await press({ kind: 'start', number: 2 });
    await settled();
    expect(git.watched.slice(2)).toEqual(['begin /repo']);
    expect(button()).toEqual({ act: 'switch', to: 'work' });
  });

  it('says that it switches, and hears one press alone and only what it offers', async () => {
    const { branch, git, goBack, switchTo } = await setUp(MAIN);
    await goBack();
    expect(git.went).toEqual([]);
    const answer = Promise.withResolvers<void>();
    git.answer = answer.promise;
    const first = switchTo();
    expect(branch().isSwitching).toBe(true);
    await switchTo();
    answer.resolve();
    await first;
    expect(git.went).toHaveLength(1);
    expect(branch().isSwitching).toBe(false);
    await switchTo();
    expect(git.went).toHaveLength(1);
  });

  it('changes nothing else that the page was told', async () => {
    const { page, press, switchTo, tick } = await setUp(MAIN);
    await tick(true, 'docs/b.md');
    await press({ kind: 'commit', id: HEAD });
    page.posted.length = 0;
    await switchTo();
    expect(new Set(page.posted.map(({ kind }) => kind))).toEqual(
      new Set(['branch']),
    );
  });

  it.each<[CheckoutEnd, string]>([
    [
      { kind: 'failed', text: 'error: Your local changes\n' },
      'Not switched. Git: error: Your local changes',
    ],
    [{ kind: 'failed', text: '' }, 'Not switched.'],
    [
      { kind: 'refused', reason: 'busy' },
      'Not switched. Another Git operation is running in this repository.',
    ],
    [{ kind: 'refused' }, 'Not switched.'],
    [
      { kind: 'refused', reason: 'no-remote' },
      'Not switched. The remote of this pull request is no longer in this repository.',
    ],
    [
      { kind: 'refused', reason: 'other-remote' },
      'Not switched. The local branch of this name follows another remote.',
    ],
    [
      { kind: 'not-fetched', failure: { kind: 'git-sign-in' } },
      'Not switched. Git could not sign in to github.com. This is separate from the GitHub sign-in. Set up a git credential helper or an SSH key for this host.',
    ],
    [
      { kind: 'not-fetched', failure: { kind: 'fetch-failed' } },
      'Not switched. Fetching the pull request failed',
    ],
    [
      { kind: 'done', notUpdated: 'fatal: Not possible to fast-forward' },
      'Switched to “work”, but it could not be fast-forwarded. Git: fatal: Not possible to fast-forward',
    ],
    [{ kind: 'done', said: 'hook: no' }, 'Switched. Git: hook: no'],
    [{ kind: 'done' }, ''],
  ])('says of %o what was not done', async (end, text) => {
    const say = vi.spyOn(vscode.window, 'showInformationMessage');
    const { branch, checkOut, git, switchTo } = await setUp(MAIN);
    git.end = end;
    await switchTo();
    expect(branch().told ?? '').toBe(text);
    expect(branch().button).toMatchObject({
      act: end.kind === 'done' ? 'back' : 'switch',
    });
    expect(say).not.toHaveBeenCalled();
    // It is over once something else is checked out.
    await checkOut({ kind: 'branch', name: 'elsewhere' });
    expect(branch().told).toBeUndefined();
  });

  it('says it by a message when the page is not seen', async () => {
    const say = vi.spyOn(vscode.window, 'showInformationMessage');
    const { git, page, switchTo } = await setUp(MAIN);
    git.end = { kind: 'failed', text: 'error: no [way](command:x)' };
    page.setVisible(false);
    await switchTo();
    expect(say.mock.calls).toEqual([
      ['Not switched. Git: error: no [way] (command:x)'],
    ]);
  });

  it('changes nothing in a workspace that is not trusted, and ends when git throws', async () => {
    const untrusted = await setUp(MAIN, {}, { mayWrite: () => false });
    await untrusted.switchTo();
    expect(untrusted.git.went).toEqual([]);
    expect(untrusted.branch().told).toBe(
      'Not switched. This workspace is not trusted.',
    );
    const throwing = await setUp(MAIN);
    throwing.git.answer = Promise.reject(new Error('secret text'));
    await throwing.switchTo();
    expect(throwing.branch()).toMatchObject({
      ...{ told: 'Not switched.', isSwitching: false },
    });
  });
});
