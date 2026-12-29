// filid:contract AC-pr-review-entries
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import { readPullUrl } from '@plumbline/core/tools/github';
import type { ReviewDependencies } from '../types/reviewDependencies';
import {
  openedOf,
  ORIGIN,
  reviewSetup,
  UPSTREAM,
  WORKTREE,
} from './helpers/reviewSetup';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const URL_OF_8 = 'https://github.com/up/r/pull/8';
const HOSTS = { enterpriseHosts: [], sshHostAliases: {} };

describe('a pull request by number or address', () => {
  afterEach(() => vi.restoreAllMocks());

  const undecided = {
    readCandidates: async () => ({
      ok: true as const,
      value: {
        candidates: [UPSTREAM, ORIGIN],
        choice: { kind: 'none', reason: 'remote-undecided' } as const,
      },
    }),
  };

  it('stands beside the list until it is known, and says there why it does not open', async () => {
    const error = { kind: 'auth-required' } as const;
    const { page, reviewer, told } = reviewSetup({
      readPullUrl: (url) => readPullUrl(url, HOSTS),
      openedPull: async () => ({ ok: false, error }),
    });
    page.open();
    await reviewer.openPage(WORKTREE, URL_OF_8);
    expect(page.posted).toContainEqual(
      expect.objectContaining({
        list: expect.objectContaining({ preview: { loading: 8 } }),
      }),
    );
    expect(told('list')?.list.preview).toEqual({
      number: 8,
      told: {
        ...{ kind: 'problem', text: 'Sign-in needed · github.com' },
        act: 'signIn',
      },
    });
    expect(told('pull')).toBeUndefined();
  });

  it('leads back to the list, which is asked for only then, beside it', async () => {
    const { asked, press, reviewer } = reviewSetup({
      readPullUrl: (url) => readPullUrl(url, HOSTS),
    });
    await reviewer.openPage(WORKTREE, URL_OF_8);
    expect(reviewer.shown().pull).toBeDefined();
    const before = asked.length;
    expect(asked.filter((one) => one.startsWith('list'))).toEqual([]);
    await press({ kind: 'back' });
    const list = ['list requested open up', 'marks 2 1'];
    expect(asked.slice(before)).toEqual(list);
    expect(reviewer.shown().list).toMatchObject({
      list: {
        ...{ repository: 'up/r', whose: 'requested' },
        preview: { number: 8 },
      },
    });
    await press({ kind: 'back' });
    expect(asked.slice(before)).toEqual(list);
  });

  it('has the list of its repository beside it when it cannot be opened', async () => {
    const { asked, reviewer } = reviewSetup({
      ...undecided,
      readPullUrl: (url) => readPullUrl(url, HOSTS),
      openedPull: async () => ({ ok: true, value: undefined }),
    });
    await reviewer.openPage(WORKTREE, 'https://github.com/me/r/pull/8');
    expect(asked).toEqual(['list requested open me', 'marks 2 1']);
    expect(reviewer.shown().list).toMatchObject({
      list: { repository: 'me/r', preview: { number: 8 } },
    });
  });

  it('asks for no list when its files are shown from before and only the renewal fails', async () => {
    let isReached = true;
    const setup = reviewSetup({
      readPullUrl: (url) => readPullUrl(url, HOSTS),
      openedPull: async (_repository, number) =>
        isReached
          ? { ok: true, value: openedOf(number) }
          : { ok: false, error: { kind: 'auth-required' } },
    });
    const { asked, reviewer } = setup;
    await reviewer.openPage(WORKTREE, URL_OF_8);
    isReached = false;
    await reviewer.openPage(WORKTREE, URL_OF_8);
    expect(reviewer.shown().pull).toBeDefined();
    expect(asked.filter((one) => one.startsWith('list'))).toEqual([]);
  });

  /** What was asked and said after the user wrote `text`. */
  const enter = async (
    text: string | undefined,
    replaced: Partial<ReviewDependencies> = {},
  ) => {
    vi.spyOn(vscode.window, 'showInputBox').mockResolvedValue(text);
    const tell = vi.spyOn(vscode.window, 'showInformationMessage');
    const run = vi.spyOn(vscode.commands, 'executeCommand');
    const { asked, page, reviewer, told } = reviewSetup({
      readPullUrl: (url) => readPullUrl(url, HOSTS),
      ...replaced,
    });
    page.open();
    // The list that the view asks for by itself is not what is looked at here.
    await vi.waitFor(() => expect(told('list')?.list.isLoading).toBe(false));
    await vi.waitFor(() =>
      expect(told('list')?.list.marks).not.toBe('waiting'),
    );
    asked.length = 0;
    await reviewer.ask();
    const said = tell.mock.calls.map(([message]) => String(message));
    const ran = run.mock.calls
      .map(([command]) => command)
      .filter((command) => command !== 'setContext');
    return { reviewer, asked, said, ran, told };
  };
  it('opens the number in the repository of the list, and shows the view', async () => {
    const { asked, ran, told } = await enter(' #12 ');
    expect(asked.slice(0, 2)).toEqual(['open up 12', 'diff upstream 12']);
    expect(ran).toEqual(['plumbline.reviewer.focus']);
    expect(told('pull')?.pull.about.number).toBe(12);
  });

  it('opens an address through the remote that names its repository', async () => {
    const { asked } = await enter('https://github.com/ME/r/pull/3/files');
    expect(asked.slice(0, 2)).toEqual(['open me 3', 'diff origin 3']);
  });

  it.each([
    [
      'https://github.com/other/r/pull/3',
      "other/r is not a repository of this folder's remotes.",
    ],
    [
      'https://git.example.org/me/r/pull/3',
      'git.example.org is not a known GitHub host.',
    ],
    ['0', 'This is neither a number nor the address of a pull request.'],
    [
      '4294967296',
      'This is neither a number nor the address of a pull request.',
    ],
    ['main', 'This is neither a number nor the address of a pull request.'],
  ])('refuses %s and says why', async (text, message) => {
    const { asked, said } = await enter(text);
    expect(said).toEqual([message]);
    expect(asked).toEqual([]);
  });

  it('does nothing without an answer', async () => {
    const { asked, said } = await enter(undefined);
    expect([asked, said]).toEqual([[], []]);
  });

  it('lets the user choose the repository of a number when none is obvious', async () => {
    const pick = vi.spyOn(vscode.window, 'showQuickPick');
    pick.mockImplementation(async (items) => (await items)[1]);
    expect((await enter('4', undecided)).asked[0]).toBe('open me 4');
    pick.mockResolvedValue(undefined);
    expect((await enter('4', undecided)).asked).toEqual([]);
  });

  it('says what is missing without a repository', async () => {
    const none = await enter('4', {
      currentWorktree: async () => ({ ok: true, value: undefined }),
    });
    expect(none.said).toEqual(['Open a file of a git repository first']);
    vi.restoreAllMocks();
    const { said } = await enter('4', {
      readCandidates: async () => ({
        ok: true,
        value: {
          candidates: [],
          choice: { kind: 'none', reason: 'unsupported-host', host: 'h' },
        },
      }),
    });
    expect(said).toEqual([
      'Not a known GitHub host · h · set plumbline.github.enterpriseHosts',
    ]);
  });

  it.each(['3', 'https://github.com/other/r/pull/3'])(
    'says that it failed when something was thrown, for %s',
    async (text) => {
      const { said } = await enter(text, {
        readCandidates: async () => {
          throw new Error('secret text');
        },
      });
      expect(said).toEqual(['Failed for an unknown reason']);
    },
  );

  it('says that git failed, not that the repository is another one', async () => {
    const { said, asked } = await enter('https://github.com/up/r/pull/3', {
      readCandidates: async () => ({
        ok: false,
        error: { kind: 'git-missing' },
      }),
    });
    expect(said).toEqual(['git failed · git-missing']);
    expect(asked).toEqual([]);
  });

  it('opens the one of a line by the address of its page', async () => {
    const { reviewer, asked } = await enter(undefined);
    await reviewer.openPage(WORKTREE, URL_OF_8);
    expect(asked[0]).toBe('open up 8');
  });
});
