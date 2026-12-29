// filid:contract AC-pr-review-repository
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import type { RepoWorktree } from '@plumbline/core/tools/repo';
import type { ReviewDependencies } from '../types/reviewDependencies';
import { ORIGIN, reviewSetup, UPSTREAM } from './helpers/reviewSetup';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

afterEach(() => vi.restoreAllMocks());

const worktreeAt = (
  root: string,
  commonDir = `${root}/.git`,
): RepoWorktree => ({
  ...{ root, commonDir, gitDir: `${root}/.git` },
  partialClone: false,
});
const ONE = worktreeAt('/work/one');
const TWO = worktreeAt('/work/two');
/** Another worktree of the first repository. */
const LINKED = worktreeAt('/work/linked', ONE.commonDir);
const remoteOf = (owner: string) => ({
  remote: 'origin',
  repository: { ...ORIGIN.repository, owner },
});
const NO_REMOTE = {
  candidates: [],
  choice: { kind: 'none', reason: 'no-github-remote' },
} as const;

/**
 * A window with these worktrees and the first in front. Each has one remote, whose owner is named like its folder.
 */
const windowOf = (
  worktrees: RepoWorktree[],
  replaced: Partial<ReviewDependencies> = {},
) => {
  const at = { worktrees, front: worktrees[0] };
  const pick = vi.spyOn(vscode.window, 'showQuickPick');
  /** Chooses the entry with this name, and gives how all of them are told apart. */
  const switchTo = async (name: string) => {
    let entries: string[] = [];
    pick.mockImplementationOnce(async (given) => {
      const items = await given;
      entries = items.map(
        ({ description, label }) => `${label} ${description}`,
      );
      return items.find(({ label }) => label === name);
    });
    await setup.press({ kind: 'repository' });
    return entries;
  };
  const setup = reviewSetup({
    currentWorktree: async () => ({ ok: true, value: at.front }),
    worktrees: async () => at.worktrees,
    readCandidates: async ({ root }) => {
      const one = remoteOf(root.split('/').at(-1) ?? '');
      const choice = { kind: 'chosen', ...one, sameAsOrigin: true } as const;
      return { ok: true, value: { candidates: [one], choice } };
    },
    ...replaced,
  });
  setup.page.open();
  const list = () => setup.told('list')?.list;
  /** The lists that were asked for. */
  const lists = () => setup.asked.filter((one) => one.startsWith('list'));
  return { ...setup, at, list, lists, switchTo };
};
const ALL = { kind: 'list', whose: 'all', state: 'open' } as const;

describe('the repository of the list', () => {
  it('stays whatever file is in front, until it is gone', async () => {
    const { at, lists, press, reviewer } = windowOf([ONE, TWO]);
    const { refresh } = reviewer;
    await press(ALL);
    at.front = TWO;
    await refresh();
    await press({ ...ALL, whose: 'requested' });
    await press(ALL);
    // The second press comes before the first has found its repository.
    await Promise.all([refresh(), refresh()]);
    at.worktrees = [TWO];
    await refresh();
    expect(lists()).toEqual([
      ...['list all open one', 'list all open one'],
      ...['list requested open one', 'list all open one'],
      ...['list all open one', 'list all open two'],
    ]);
  });

  it('is another one once the user switches to it, and stays there', async () => {
    const setup = windowOf([ONE, LINKED, TWO]);
    const { list, lists, press, reviewer, switchTo } = setup;
    await press(ALL);
    expect(await switchTo('two/r')).toEqual([
      ...['one/r origin · one', 'two/r origin · two'],
    ]);
    expect(list()?.repository).toBe('two/r');
    await reviewer.refresh();
    expect(await switchTo('one/r')).toHaveLength(2);
    expect(lists()).toEqual([
      ...['list all open one', 'list all open two'],
      ...['list all open two', 'list all open one'],
    ]);
  });

  it('is offered with every remote, without those that cannot be read', async () => {
    const { list, press, switchTo } = windowOf([ONE, TWO, worktreeAt('/x')], {
      readCandidates: async ({ root }) => {
        if (root === '/x') {
          throw new Error('secret text');
        }
        const choice = {
          kind: 'chosen',
          ...UPSTREAM,
          sameAsOrigin: false,
        } as const;
        return {
          ok: true,
          value: { candidates: [UPSTREAM, ORIGIN], choice },
        };
      },
    });
    await press(ALL);
    expect(await switchTo('')).toEqual([
      ...['up/r upstream · one', 'me/r origin · one'],
      ...['up/r upstream · two', 'me/r origin · two'],
    ]);
    expect(list()?.rows).toHaveLength(2);
  });

  it('can be chosen where the one in front has none on GitHub', async () => {
    const { list, press, switchTo } = windowOf([ONE, TWO], {
      readCandidates: async ({ root }) => {
        const one = remoteOf('two');
        const choice = { kind: 'chosen', ...one, sameAsOrigin: true } as const;
        const value =
          root === ONE.root ? NO_REMOTE : { candidates: [one], choice };
        return { ok: true, value };
      },
    });
    await press(ALL);
    expect(list()?.told).toEqual({
      ...{ kind: 'note', text: 'No remote is on GitHub', act: 'repository' },
    });
    await switchTo('two/r');
    expect(list()?.repository).toBe('two/r');
  });

  it('is listed also while the others are still read, or cannot be found', async () => {
    let answer = (_: readonly RepoWorktree[]) => {};
    const { list, press, switchTo } = windowOf([ONE, TWO], {
      worktrees: () =>
        new Promise((resolve) => {
          answer = resolve;
        }),
    });
    const listing = press(ALL);
    await vi.waitFor(() => expect(list()?.rows).toHaveLength(2));
    answer([ONE, TWO]);
    await listing;
    expect(list()?.rows).toHaveLength(2);
    expect(await switchTo('')).toHaveLength(2);
    vi.restoreAllMocks();
    const none = windowOf([ONE], {
      worktrees: () => Promise.reject(new Error('secret text')),
    });
    await none.press(ALL);
    expect(none.list()?.repository).toBe('one/r');
  });
});
