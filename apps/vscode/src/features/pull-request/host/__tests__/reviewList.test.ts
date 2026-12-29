// filid:contract AC-pr-review-list
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import type { GithubFailure, PullList } from '@plumbline/core/tools/github';
import type { Result } from '@plumbline/core/tools/git';
import type { ToHost } from '../types/toHost';
import {
  COUNTS,
  memoryFiles,
  ORIGIN,
  pageOf,
  reviewSetup,
  UPSTREAM,
  WORKTREE,
} from './helpers/reviewSetup';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const ALL: ToHost = { kind: 'list', whose: 'all', state: 'open' };
const MINE: ToHost = { kind: 'list', whose: 'mine', state: 'open' };

/** A reviewer whose page is there, and its list as `numbers` and as a whole. */
const setUp = (replaced?: Parameters<typeof reviewSetup>[0]) => {
  const made = reviewSetup(replaced);
  made.page.open();
  const list = () => made.told('list')?.list;
  const numbers = () => list()?.rows.map(({ number }) => number);
  return { ...made, list, numbers };
};

describe('the list of pull requests', () => {
  afterEach(() => vi.restoreAllMocks());

  it('is asked for by itself, once, when the view is first seen', async () => {
    const { asked, page, told } = reviewSetup();
    expect(asked).toEqual([]);
    page.open();
    page.say({ kind: 'ready' });
    expect(told('list')?.list).toMatchObject({
      ...{ whose: 'requested', state: 'open', rows: [], isLoading: true },
    });
    const first = ['list requested open up', 'marks 2 1'];
    await vi.waitFor(() => expect(asked).toEqual(first));
    page.setVisible(false);
    page.setVisible(true);
    await Promise.resolve();
    expect(asked).toEqual(first);
  });

  it('has the files of what was sent looked through once, when the view is first seen', async () => {
    const files = memoryFiles();
    const asked: ((kept: readonly unknown[]) => boolean)[] = [];
    // A spy would take the failure for itself.
    const removeAllOld = (isDone: (kept: readonly unknown[]) => boolean) => {
      asked.push(isDone);
      return Promise.reject(new Error('EACCES'));
    };
    const made = reviewSetup({ unsent: { ...files, removeAllOld } });
    expect(asked).toHaveLength(0);
    made.page.open();
    made.page.setVisible(false);
    made.page.setVisible(true);
    expect(asked).toHaveLength(1);
    expect(asked[0]?.([])).toBe(true);
    expect(asked[0]?.(['no operation'])).toBe(false);
    await vi.waitFor(() =>
      expect(made.told('list')?.list.rows).toHaveLength(2),
    );
  });

  it('is shown before its marks, which come with a second question', async () => {
    let answer: (() => void) | undefined;
    const { asked, list, press } = setUp({
      pullMarks: () =>
        new Promise((resolve) => {
          const value = new Map([[2, { checks: 'failed' }]] as const);
          answer = () => resolve({ ok: true, value });
        }),
    });
    const pressed = press(ALL);
    await vi.waitFor(() => expect(answer).toBeDefined());
    const row = { state: 'open', updatedAt: 0, author: 'ann', unsent: 0 };
    const rows = [
      { ...row, number: 2, title: 'Title 2' },
      { ...row, number: 1, title: 'Title 1' },
    ];
    expect(list()).toEqual({
      ...{ repository: 'up/r', whose: 'all', state: 'open', counts: COUNTS },
      ...{ rows, marks: 'waiting', hasMore: false, isLoading: false },
    });
    answer?.();
    await pressed;
    expect(list()).toMatchObject({
      ...{ marks: 'here', rows: [{ ...rows[0], checks: 'failed' }, rows[1]] },
    });
    expect(asked).toEqual(['list all open up']);
  });

  it('stays without marks when these fail', async () => {
    const { list, numbers, press } = setUp({
      pullMarks: async () => ({ ok: false, error: { kind: 'auth-required' } }),
    });
    await press(ALL);
    expect(numbers()).toEqual([2, 1]);
    expect(list()).toMatchObject({ marks: 'failed' });
    expect(list()).not.toHaveProperty('told');
  });

  it('keeps the numbers of the lists while another one of the same state is asked for', async () => {
    let isHeld = false;
    const { list, press } = setUp({
      listPulls: async () => {
        await (isHeld ? new Promise(() => undefined) : undefined);
        const { value } = pageOf([1]);
        return { ok: true, value: { ...value, counts: COUNTS } };
      },
    });
    await press(ALL);
    isHeld = true;
    void press(MINE);
    await vi.waitFor(() =>
      expect(list()).toMatchObject({ whose: 'mine', isLoading: true }),
    );
    expect(list()).toMatchObject({ rows: [], counts: COUNTS });
    expect(list()?.repository).toBe('up/r');
    void press({ kind: 'list', whose: 'mine', state: 'merged' });
    await vi.waitFor(() => expect(list()?.state).toBe('merged'));
    expect(list()).not.toHaveProperty('counts');
  });

  it('adds a page when the user wants more, each pull request once', async () => {
    const pages = [pageOf([5, 4], 'c1'), pageOf([4, 3])];
    const after: unknown[] = [];
    const { asked, list, numbers, press } = setUp({
      listPulls: async (_kind, _repository, cursor) => {
        after.push(cursor);
        return pages[after.length - 1]!;
      },
    });
    await press(ALL);
    expect(list()?.hasMore).toBe(true);
    const more = { kind: 'more' } as const;
    await Promise.all([press(more), press(more)]);
    expect(numbers()).toEqual([5, 4, 3]);
    await press(more);
    expect(after).toEqual([undefined, 'c1']);
    expect(asked).toEqual(['marks 5 4', 'marks 3']);
  });

  it('keeps what it has when a further page fails, and asks for that again', async () => {
    const after: unknown[] = [];
    const { list, numbers, press } = setUp({
      listPulls: async (_kind, _repository, cursor) => {
        after.push(cursor);
        return after.length === 2
          ? { ok: false, error: { kind: 'failed', reason: 'status-502' } }
          : pageOf([6 - after.length], 'c1');
      },
    });
    await press(ALL);
    await press({ kind: 'more' });
    expect(numbers()).toEqual([5]);
    expect(list()).toMatchObject({
      told: { kind: 'problem', text: 'GitHub unreachable', act: 'retry' },
      hasMore: true,
    });
    await press({ kind: 'retry' });
    expect(numbers()).toEqual([5, 3]);
    expect(list()).not.toHaveProperty('told');
    expect(after).toEqual([undefined, 'c1', 'c1']);
    await press({ kind: 'retry' });
    expect(after).toHaveLength(3);
  });

  it.each<[GithubFailure, object]>([
    [
      { kind: 'auth-required' },
      { text: 'Sign-in needed · github.com', act: 'signIn' },
    ],
    [
      { kind: 'failed', reason: 'ENOTFOUND' },
      { text: 'GitHub unreachable', act: 'retry' },
    ],
    [{ kind: 'rate-limited' }, { text: 'GitHub unreachable', act: 'retry' }],
  ])('says why there is none: %j', async (error, told) => {
    const { list, press } = setUp({
      listPulls: async () => ({ ok: false, error }),
    });
    await press(ALL);
    expect(list()).toMatchObject({ rows: [], told });
  });

  it('says that it failed when something was thrown', async () => {
    const thrown = async () => {
      throw new Error('secret text');
    };
    for (const name of [
      'currentWorktree',
      'readCandidates',
      'listPulls',
    ] as const) {
      const { list, press } = setUp({ [name]: thrown });
      await press(ALL);
      expect(list()?.told?.text, name).toBe('Failed for an unknown reason');
      vi.restoreAllMocks();
    }
  });

  it('says until when a limit of GitHub lasts, an hour at most', async () => {
    const texts: string[] = [];
    for (const limit of [
      ...[{ retryAfter: 60 }, { resetAt: 3 * 86_400 + 60 }],
      ...[{ retryAfter: 1_000_000 }, { retryAfter: 0 }],
    ]) {
      const { list, press } = setUp({
        listPulls: async () => ({
          ok: false,
          error: { kind: 'rate-limited', ...limit },
        }),
      });
      await press(ALL);
      texts.push(list()?.told?.text ?? '');
      vi.restoreAllMocks();
    }
    expect(texts[0]).toMatch(/^GitHub limit reached · until \d+:01 [AP]M$/);
    expect(texts[1]).toBe(texts[0]);
    expect(texts[2]).toMatch(/^GitHub limit reached · until \d+:00 [AP]M$/);
    expect(texts[2]).not.toBe(texts[3]);
    expect(texts[3]).toMatch(/until \d+:00 [AP]M$/);
  });

  it('asks a host again only once its limit has ended, and keeps what it has', async () => {
    let now = 1000;
    let isLimited = true;
    const asked: string[] = [];
    const { list, numbers, press } = setUp({
      nowSeconds: () => now,
      listPulls: async (_kind, { host }, after) => {
        asked.push([host, after].join(' ').trim());
        return after !== undefined && isLimited
          ? { ok: false, error: { kind: 'rate-limited', retryAfter: 600 } }
          : pageOf([asked.length], 'c1');
      },
    });
    const more = { kind: 'more' } as const;
    await press(ALL);
    await press(more);
    const limited = list()?.told;
    expect(limited?.text).toMatch(/^GitHub limit reached · until /);
    now += 599;
    await press(more);
    expect([list()?.told, numbers()]).toEqual([limited, [1]]);
    await press(MINE);
    expect(list()?.told).toEqual(limited);
    expect(asked).toEqual(['github.com', 'github.com c1']);
    // The clock is set back, and the wait begins again but is no longer.
    now -= 5 * 3600;
    await press(ALL);
    expect(asked).toHaveLength(2);
    now += 600;
    isLimited = false;
    await press(ALL);
    await press(more);
    expect(asked).toHaveLength(4);
    expect(list()).not.toHaveProperty('told');
  });

  it('asks another host while the limit of one lasts, also one that the marks met', async () => {
    const elsewhere = {
      remote: 'work',
      repository: { ...UPSTREAM.repository, host: 'ghe.example.org' },
    };
    const pick = vi.spyOn(vscode.window, 'showQuickPick');
    pick.mockImplementation(async (items) => (await items)[1]);
    const asked: string[] = [];
    const { press } = setUp({
      readCandidates: async () => ({
        ok: true,
        value: {
          candidates: [ORIGIN, elsewhere],
          choice: { kind: 'chosen', ...ORIGIN, sameAsOrigin: true },
        },
      }),
      listPulls: async (_kind, { host }) => {
        asked.push(host);
        return pageOf([1]);
      },
      pullMarks: async () => ({
        ...{ ok: false, error: { kind: 'rate-limited', retryAfter: 600 } },
      }),
    });
    await press(ALL);
    await press(ALL);
    await press({ kind: 'repository' });
    expect(asked).toEqual(['github.com', 'ghe.example.org']);
  });

  it('asks again after a limit without an end', async () => {
    let calls = 0;
    const { press } = setUp({
      listPulls: async () => {
        calls += 1;
        return { ok: false, error: { kind: 'rate-limited' } };
      },
    });
    await press(ALL);
    await press(ALL);
    expect(calls).toBe(2);
  });

  it('says that there is no repository, or none on GitHub, or that git failed', async () => {
    const toldWith = async (replaced: Parameters<typeof reviewSetup>[0]) => {
      const { list, press } = setUp(replaced);
      await press(ALL);
      const { kind, text } = list()?.told ?? {};
      vi.restoreAllMocks();
      return [kind, text];
    };
    const none = (
      reason: 'no-github-remote' | 'unsupported-host',
      host?: string,
    ) => ({
      readCandidates: async () => ({
        ok: true as const,
        value: {
          candidates: [],
          choice: { kind: 'none' as const, reason, ...(host && { host }) },
        },
      }),
    });
    const failing = (kind: 'dubious-ownership' | 'git-missing') => async () =>
      ({ ok: false, error: { kind } }) as const;
    expect(await toldWith({ listPulls: async () => pageOf([]) })).toEqual([
      ...[undefined, undefined],
    ]);
    expect(
      await toldWith({
        currentWorktree: async () => ({ ok: true, value: undefined }),
      }),
    ).toEqual(['note', 'Open a file of a git repository first']);
    expect(await toldWith(none('no-github-remote'))).toEqual([
      ...['note', 'No remote is on GitHub'],
    ]);
    expect(await toldWith(none('unsupported-host', 'git.example.org'))).toEqual(
      [
        'note',
        'Not a known GitHub host · git.example.org · set plumbline.github.enterpriseHosts',
      ],
    );
    expect(await toldWith({ readCandidates: failing('git-missing') })).toEqual([
      ...['problem', 'git failed · git-missing'],
    ]);
    expect(
      await toldWith({ currentWorktree: failing('dubious-ownership') }),
    ).toEqual(['problem', 'git failed · dubious-ownership']);
  });

  it('asks the repository the user chose, also after a refresh', async () => {
    const pick = vi.spyOn(vscode.window, 'showQuickPick');
    pick.mockImplementation(async (items) => (await items)[1]);
    const { asked, list, press, reviewer } = setUp();
    await press(ALL);
    await press({ kind: 'repository' });
    expect(list()?.repository).toBe('me/r');
    await reviewer.refresh();
    pick.mockResolvedValue(undefined);
    await press({ kind: 'repository' });
    expect(asked.filter((one) => one.startsWith('list'))).toEqual([
      ...['list all open up', 'list all open me', 'list all open me'],
    ]);
  });

  it('keeps to the worktree it lists when the user chooses a repository of it', async () => {
    const pick = vi.spyOn(vscode.window, 'showQuickPick');
    pick.mockImplementation(async (items) => (await items)[1]);
    const other = { ...WORKTREE, commonDir: '/other/.git', root: '/other' };
    let current = WORKTREE;
    const read: string[] = [];
    // The view is not open, which would ask for a list of its own.
    const { press, reviewer } = reviewSetup({
      currentWorktree: async () => ({ ok: true, value: current }),
      readCandidates: async ({ root }) => {
        read.push(root);
        return {
          ok: true,
          value: {
            candidates: [UPSTREAM, ORIGIN],
            choice: { kind: 'chosen', ...UPSTREAM, sameAsOrigin: false },
          },
        };
      },
    });
    await press(ALL);
    current = other;
    await press({ kind: 'repository' });
    expect(read).toEqual(['/repo', '/repo']);
    expect(reviewer.shown().list).toMatchObject({
      list: { repository: 'me/r' },
    });
  });

  it('lets the user choose when no remote is the obvious one', async () => {
    const { asked, list, press } = setUp({
      readCandidates: async () => ({
        ok: true,
        value: {
          candidates: [UPSTREAM, ORIGIN],
          choice: { kind: 'none', reason: 'remote-undecided' },
        },
      }),
    });
    await press(ALL);
    expect(list()).toMatchObject({
      told: { kind: 'note', text: 'Remote not decided', act: 'repository' },
    });
    expect(asked).toEqual([]);
  });

  it('drops the repository of a request that a newer one overtook', async () => {
    const answers: (() => void)[] = [];
    const { asked, press } = reviewSetup({
      readCandidates: () =>
        new Promise((resolve) => {
          const choice = {
            kind: 'chosen',
            ...(answers.length === 0 ? UPSTREAM : ORIGIN),
            sameAsOrigin: false,
          } as const;
          const value = { candidates: [UPSTREAM, ORIGIN], choice };
          answers.push(() => resolve({ ok: true, value }));
        }),
    });
    const first = press(ALL);
    await vi.waitFor(() => expect(answers).toHaveLength(1));
    const second = press(MINE);
    await vi.waitFor(() => expect(answers).toHaveLength(2));
    answers.reverse().forEach((answer) => answer());
    await Promise.all([first, second]);
    expect(asked).toEqual(['list mine open me', 'marks 2 1']);
  });

  it('drops an answer that a newer request overtook, of a list and of its marks', async () => {
    const answers: ((page: Result<PullList, GithubFailure>) => void)[] = [];
    const signals: AbortSignal[] = [];
    const { list, numbers, press, reviewer } = setUp({
      listPulls: (_kind, _repository, _after, signal) => {
        signals.push(signal);
        return new Promise((resolve) => answers.push(resolve));
      },
      pullMarks: (_repository, _numbers, signal) => {
        signals.push(signal!);
        return new Promise(() => undefined);
      },
    });
    const first = press(ALL);
    await vi.waitFor(() => expect(answers).toHaveLength(1));
    expect(list()?.isLoading).toBe(true);
    void press(ALL);
    await vi.waitFor(() => expect(answers).toHaveLength(2));
    answers[1]?.(pageOf([9]));
    answers[0]?.(pageOf([8]));
    await first;
    await vi.waitFor(() => expect(signals).toHaveLength(3));
    expect(numbers()).toEqual([9]);
    expect(signals.map(({ aborted }) => aborted)).toEqual([true, false, false]);
    void press(MINE);
    expect(signals[2]?.aborted).toBe(true);
    reviewer.dispose();
  });
});
