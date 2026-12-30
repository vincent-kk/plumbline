// filid:contract AC-pr-review-pull
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { OpenedPull } from '@plumbline/tools/github';
import type { PullDiffFailure } from '@plumbline/features/pull-request/diff';
import {
  BASE,
  changed,
  diffOf,
  FACTS,
  HEAD,
  openedOf,
  pageOf,
  reviewSetup,
} from './helpers/reviewSetup';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const NEW_HEAD = 'd'.repeat(40);
const LIST = { kind: 'list', whose: 'all', state: 'open' } as const;
const preview = (number: number) => ({ kind: 'preview', number }) as const;
const start = (number: number) => ({ kind: 'start', number }) as const;
const ofGithub = (asked: readonly string[]) =>
  asked.filter((one) => /^(?:list|marks|open|more)/.test(one));

describe('a pull request of the list', () => {
  afterEach(() => vi.restoreAllMocks());

  it('costs one question, whether it is looked at first or read at once', async () => {
    const { asked, page, press, told } = reviewSetup();
    page.open();
    await press(LIST);
    asked.length = 0;
    const looking = press(preview(2));
    expect(told('list')?.list.preview).toEqual({ loading: 2 });
    await looking;
    expect(told('list')?.list.preview).toEqual({
      ...{ id: 'PR_2', number: 2, title: 'Work', author: 'ann', updatedAt: 0 },
      ...{ state: 'open', decision: 'approved', checks: 'passed', unsent: 0 },
      ...{ branch: 'work', base: 'main', isMine: false, commits: 1 },
      ...{ files: 2, additions: 3, deletions: 1, missing: [] },
      bodyHtml: '<p>Hello</p>',
    });
    expect(asked).toEqual(['open up 2']);
    await press(start(2));
    expect(asked).toEqual(['open up 2', 'diff upstream 2']);
    await press({ kind: 'back' });
    expect(told('list')?.list.preview).toMatchObject({ number: 2 });
    await press(start(2));
    expect(asked).toEqual(['open up 2', 'diff upstream 2']);
    await press({ kind: 'back' });
    await press(start(1));
    expect(ofGithub(asked)).toEqual(['open up 2', 'open up 1']);
  });

  it('marks its author as the user by the account, in any case, but no row of a list', async () => {
    const { page, press, told } = reviewSetup({
      listPulls: async () => {
        const { value } = pageOf([2]);
        const pulls = value.pulls.map((one) => ({ ...one, author: 'ME' }));
        return { ok: true, value: { ...value, pulls } };
      },
      openedPull: async (_repository, number) => ({
        ok: true,
        value: openedOf(number, { author: 'ME' }),
      }),
    });
    page.open();
    await press(LIST);
    await press(preview(2));
    const { preview: beside, rows } = told('list')?.list ?? {};
    expect(rows?.[0]?.author).toBe('ME');
    expect(beside).toMatchObject({ author: 'ME (You)' });
  });

  it('has its commits and its files with what is known of them', async () => {
    const files = [
      changed('a.txt', { additions: 5, deletions: 0 }),
      changed('new', { status: 'added' }),
      changed('to', { status: 'renamed', oldPath: 'from' }),
      changed('sub', { status: 'retyped', newMode: '160000' }),
      changed('b.png', {
        ...{ status: 'deleted', additions: undefined, deletions: undefined },
      }),
    ];
    const about = (path: string) => ({
      ...({
        path,
        side: 'head',
        isResolved: false,
        isOutdated: false,
      } as const),
      ...{ comments: [], commentCount: 1 },
    });
    const { read, told } = reviewSetup({
      openDiff: async () => ({ ok: true, value: diffOf(files) }),
      openedPull: async (_repository, number) => ({
        ok: true,
        value: openedOf(number, {
          viewed: new Map([
            ['a.txt', 'dismissed'],
            ['new', 'viewed'],
          ]),
          threads: [about('new'), about('new')],
        }),
      }),
    });
    await read();
    expect(told('files-view')?.filesView).toEqual({
      ...{ isList: false, isCompact: true },
    });
    expect(told('pull')?.pull).toMatchObject({
      commits: [{ id: HEAD, title: 'One', author: 'ann', at: 5 }],
      ...{ told: [], isRenewing: false },
    });
    const row = { added: 1, removed: 1, viewed: 'unknown', threads: 0 };
    expect(told('files')).toEqual({
      ...{ kind: 'files', of: '', head: HEAD, hidden: [] },
      filters: [{ name: 'Hide docs', isOn: false }],
      files: [
        {
          ...{ path: 'a.txt', kind: 'M', added: 5, removed: 0 },
          ...{ viewed: 'dismissed', threads: 0, hasText: true },
        },
        {
          ...{ ...row, path: 'new', kind: 'A' },
          ...{ viewed: 'viewed', threads: 2, hasText: true },
        },
        { ...row, path: 'to', kind: 'R', hasText: true },
        { ...row, path: 'sub', kind: 'T', hasText: false },
        {
          ...{ path: 'b.png', kind: 'D', viewed: 'unknown', threads: 0 },
          hasText: true,
        },
      ],
    });
  });

  it('is only one that the list has', async () => {
    const { asked, page, press } = reviewSetup();
    page.open();
    await press(start(2));
    await press(LIST);
    asked.length = 0;
    await press(start(9));
    await press(preview(9));
    expect(asked).toEqual([]);
  });

  it('is shown at once when it is opened again, and compared again only for new commits', async () => {
    let facts = FACTS;
    let hold = Promise.resolve();
    const compared: string[] = [];
    const { press, read, told } = reviewSetup({
      openedPull: async (_repository, number) => {
        await hold;
        const viewed = new Map([['a.txt', 'viewed']] as const);
        const value = { ...openedOf(number, { viewed }), facts };
        return { ok: true, value: { ...value, facts: { ...facts, number } } };
      },
      openDiff: async (_pull, askFacts) => {
        const answer = await askFacts();
        const now = answer.ok && answer.value ? answer.value : FACTS;
        compared.push(now.head);
        return { ok: true, value: diffOf([changed('a.txt')], { facts: now }) };
      },
    });
    await read(2);
    await press({ kind: 'back' });
    await press(start(1));
    expect(compared).toEqual([HEAD, HEAD]);
    let release: () => void = () => undefined;
    hold = new Promise<void>((done) => (release = done));
    facts = { ...FACTS, head: NEW_HEAD };
    await press({ kind: 'back' });
    void press(start(2));
    await vi.waitFor(() => expect(told('files')).toBeDefined());
    expect(told('pull')?.pull).toMatchObject({
      ...{ isRenewing: true, about: { number: 2 } },
    });
    expect(compared).toHaveLength(2);
    release();
    await vi.waitFor(() => expect(told('pull')?.pull.isRenewing).toBe(false));
    expect(compared).toEqual([HEAD, HEAD, NEW_HEAD]);
    expect(told('files')?.files).toHaveLength(1);
  });

  it('is asked for again by the button of the view, with the commit that is picked', async () => {
    const { asked, press, read, reviewer, told } = reviewSetup();
    await read();
    await press({ kind: 'commit', id: HEAD });
    asked.length = 0;
    await reviewer.refresh();
    expect(asked).toEqual(['open up 2']);
    expect(told('files')?.of).toBe(HEAD);
  });

  it('ends the work for the one before, whose answers are dropped', async () => {
    const answers = new Map<number, (opened: OpenedPull) => void>();
    const signals: AbortSignal[] = [];
    const { page, press, told } = reviewSetup({
      openedPull: (_repository, number, signal) => {
        signals.push(signal!);
        return new Promise((resolve) =>
          answers.set(number, (value) => resolve({ ok: true, value })),
        );
      },
    });
    page.open();
    await press(LIST);
    const first = press(start(2));
    const second = press(preview(1));
    answers.get(2)?.(openedOf(2));
    answers.get(1)?.(openedOf(1));
    await Promise.all([first, second]);
    expect(signals.map(({ aborted }) => aborted)).toEqual([true, false]);
    // The press to read the first one ended with it.
    expect(told('pull')).toBeUndefined();
    expect(told('list')?.list.preview).toMatchObject({ number: 1 });
  });

  it('ends a fetch when another one is opened, and with the list', async () => {
    const signals: AbortSignal[] = [];
    const { page, press } = reviewSetup({
      openDiff: (_pull, _facts, signal) => {
        signals.push(signal);
        return new Promise(() => undefined);
      },
    });
    page.open();
    await press(LIST);
    void press(start(2));
    await vi.waitFor(() => expect(signals).toHaveLength(1));
    // To look at the list ends nothing.
    await press({ kind: 'back' });
    expect(signals[0]?.aborted).toBe(false);
    void press(start(1));
    expect(signals[0]?.aborted).toBe(true);
    await vi.waitFor(() => expect(signals).toHaveLength(2));
    await press(LIST);
    expect(signals[1]?.aborted).toBe(true);
  });

  it('asks for further files and conversations one after the other, and shows the files before', async () => {
    const answers: (() => void)[] = [];
    const next = [{ files: '100', threads: 't' }, { files: '200' }, undefined];
    const { read, told } = reviewSetup({
      openedPull: async (_repository, number) => ({
        ok: true,
        value: openedOf(number, { viewed: new Map(), next: next[0]! }),
      }),
      morePull: async (_repository, _number, from) => {
        const at = next.findIndex(
          (one) => JSON.stringify(one) === JSON.stringify(from),
        );
        await new Promise<void>((done) => answers.push(done));
        const after = next[at + 1];
        const viewed = new Map([
          [at === 0 ? 'a.txt' : 'docs/b.md', 'viewed'],
        ] as const);
        const value = { viewed, threads: [], ...(after && { next: after }) };
        return { ok: true, value };
      },
    });
    const viewed = () => told('files')?.files.map((one) => one.viewed);
    const reading = read();
    await vi.waitFor(() => expect(viewed()).toEqual(['unknown', 'unknown']));
    expect(answers).toHaveLength(1);
    answers[0]?.();
    await vi.waitFor(() => expect(answers).toHaveLength(2));
    expect(viewed()).toEqual(['viewed', 'unknown']);
    answers[1]?.();
    await reading;
    expect(viewed()).toEqual(['viewed', 'viewed']);
    expect(answers).toHaveLength(2);
  });

  it('says that a further page failed, and asks for that one alone again', async () => {
    let isFailing = true;
    const { asked, press, read, told } = reviewSetup({
      openedPull: async (_repository, number) => {
        asked.push('open');
        const next = { files: '100' };
        return { ok: true, value: openedOf(number, { next }) };
      },
      morePull: async () => {
        asked.push('more');
        return isFailing
          ? { ok: false, error: { kind: 'failed', reason: 'status-502' } }
          : { ok: true, value: { viewed: new Map(), threads: [] } };
      },
    });
    await read();
    expect(told('pull')?.pull.told).toEqual([
      {
        ...{ kind: 'problem', act: 'retry' },
        text: 'Viewed marks and comments could not be read for some files · GitHub unreachable',
      },
    ]);
    expect(told('files')?.files).toHaveLength(2);
    isFailing = false;
    asked.length = 0;
    await press({ kind: 'retry' });
    expect(asked).toEqual(['more']);
    expect(told('pull')?.pull.told).toEqual([]);
  });

  it.each<[Exclude<PullDiffFailure, { kind: 'cancelled' }>, string]>([
    [{ kind: 'fetch-failed' }, 'Fetching the pull request failed'],
    [
      { kind: 'head-not-found' },
      'The commits of this pull request were not found',
    ],
    [{ kind: 'base-not-found' }, 'Base not found'],
    [
      { kind: 'base-not-found', isShallow: true },
      'Base not found · This clone may end before it. git fetch --unshallow in a terminal brings the rest',
    ],
    [
      { kind: 'git-sign-in' },
      'Git could not sign in to github.com. This is separate from the GitHub sign-in. Set up a git credential helper or an SSH key for this host.',
    ],
    [
      { kind: 'git-host-key' },
      'Git does not know the SSH host key of github.com. Connect to it once in a terminal, then try again.',
    ],
    [{ kind: 'git', reason: 'git-missing' }, 'git failed · git-missing'],
    [
      { kind: 'github', failure: { kind: 'failed', reason: 'x' } },
      'GitHub unreachable',
    ],
  ])('says why it has no files, and tries again: %j', async (error, text) => {
    let calls = 0;
    const { asked, files, press, read, told } = reviewSetup({
      openDiff: async () =>
        (calls += 1) === 1
          ? { ok: false, error }
          : { ok: true, value: diffOf([changed('a.txt')]) },
    });
    await read();
    expect(told('files')).toMatchObject({
      ...{ files: [], told: { kind: 'problem', text, act: 'retry' } },
    });
    expect(told('pull')?.pull.about.title).toBe('Work');
    asked.length = 0;
    await press({ kind: 'retry' });
    expect(files()).toEqual(['a.txt']);
    expect(told('files')).not.toHaveProperty('told');
    expect(ofGithub(asked)).toEqual([]);
  });

  it('says that there is none, or that something was thrown', async () => {
    const thrown = async () => {
      throw new Error('secret text');
    };
    const none = reviewSetup({
      openedPull: async () => ({ ok: true, value: undefined }),
    });
    await none.read();
    expect(none.told('list')?.list.preview).toEqual({
      ...{ number: 2, told: { kind: 'note', text: 'No such pull request' } },
    });
    vi.restoreAllMocks();
    const failed = 'Failed for an unknown reason';
    const opening = reviewSetup({ openedPull: thrown });
    await opening.read();
    expect(opening.told('list')?.list.preview).toMatchObject({
      told: { text: failed },
    });
    vi.restoreAllMocks();
    const commits = reviewSetup({ listCommits: thrown });
    await commits.read();
    expect(commits.told('pull')?.pull.told).toMatchObject([{ text: failed }]);
    expect(commits.files()).toHaveLength(2);
  });

  it('says that it differs from GitHub, or that git had several bases to choose from', async () => {
    const { read, told } = reviewSetup({
      openDiff: async () => ({
        ok: true,
        value: diffOf([changed('a.txt')], {
          severalBases: true,
          differs: {
            here: { files: 1, additions: 2, deletions: 3 },
            github: { files: 2, additions: 4, deletions: 5 },
          },
        }),
      }),
      openedPull: async (_repository, number) => ({
        ok: true,
        value: openedOf(number, { commits: 3 }),
      }),
    });
    await read();
    expect(told('pull')?.pull.told).toEqual([
      {
        kind: 'warning',
        text: 'Differs from GitHub · here 1 file +2 −3 · GitHub 2 files +4 −5',
      },
      {
        kind: 'warning',
        text: 'Differs from GitHub · here 1 commit · GitHub 3 commits',
      },
      {
        kind: 'warning',
        text: 'Several base commits. Some changes may come from the base branch.',
      },
    ]);
  });
});

describe('the files of a commit', () => {
  afterEach(() => vi.restoreAllMocks());

  it('come from the repository once, and GitHub is asked for nothing', async () => {
    const { asked, files, press, read, told } = reviewSetup();
    await read();
    asked.length = 0;
    await press({ kind: 'commit', id: HEAD });
    expect([told('files')?.of, files()]).toEqual([HEAD, ['one.txt']]);
    await press({ kind: 'commit', id: '' });
    expect(files()).toEqual(['a.txt', 'docs/b.md']);
    await press({ kind: 'commit', id: HEAD });
    await press({ kind: 'commit', id: NEW_HEAD });
    expect(told('files')?.of).toBe(HEAD);
    expect(asked.filter((one) => !one.startsWith('filter'))).toEqual([
      'files a',
    ]);
  });

  it('are told to have failed, and are read again', async () => {
    let isFailing = true;
    const value = { parent: BASE, files: [changed('x')], total: 1 };
    const error = { kind: 'data-not-fetched', stderr: '' } as const;
    const failure = { ok: false, error } as const;
    const { files, press, read, told } = reviewSetup({
      commitFiles: async () => (isFailing ? failure : { ok: true, value }),
    });
    await read();
    await press({ kind: 'commit', id: HEAD });
    expect(told('files')).toMatchObject({
      ...{ of: HEAD, files: [] },
      told: { text: 'git failed · data-not-fetched' },
    });
    await press({ kind: 'commit', id: '' });
    expect(files()).toHaveLength(2);
    await press({ kind: 'commit', id: HEAD });
    isFailing = false;
    await press({ kind: 'retry' });
    expect(files()).toEqual(['x']);
  });

  it('give way to all changes when the commit is gone from the pull request', async () => {
    let facts = FACTS;
    const { press, read, reviewer, told } = reviewSetup({
      openedPull: async (_repository, number) => ({
        ok: true,
        value: openedOf(number, { facts }),
      }),
      openDiff: async (_pull, askFacts) => {
        const answer = await askFacts();
        const now = (answer.ok && answer.value) || FACTS;
        return { ok: true, value: diffOf([changed('a')], { facts: now }) };
      },
      listCommits: async (_wt, _base, head) => ({
        ok: true,
        value: [{ id: head, title: '', author: '', authorTime: 0 }],
      }),
    });
    await read();
    await press({ kind: 'commit', id: HEAD });
    facts = { ...FACTS, head: NEW_HEAD };
    await reviewer.refresh();
    expect(told('files')).toMatchObject({ of: '', files: [{ path: 'a' }] });
  });
});
