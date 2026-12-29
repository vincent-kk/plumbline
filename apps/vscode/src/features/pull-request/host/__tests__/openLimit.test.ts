// filid:contract AC-pr-review-limit
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import type { ChangedFile } from '@plumbline/core/features/pull-request/diff';
import {
  resetHost,
  window as host,
} from '#vscode/__tests__/helpers/fakeVscode';
import {
  BASE,
  changed,
  diffOf,
  HEAD,
  reviewSetup,
  WORKTREE,
} from './helpers/reviewSetup';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));
vi.mock('#vscode/tools/revisions/constants/openedFilesMax', () => ({
  OPENED_FILES_MAX: 3,
}));

interface Request {
  readonly title: string;
  readonly multiDiffSourceUri: vscode.Uri;
  readonly resources: readonly { readonly modifiedUri: vscode.Uri }[];
}
const FILES = ['a', 'b', 'c', 'd', 'e', 'f'].map((name) => changed(name));
const NAMED = 'plumbline-cut-review';
/** Which files are open. */
const PAGE = { start: 0, end: 3, total: 6 };

describe('all changes that are too many to be opened at once', () => {
  let review: ReturnType<typeof reviewSetup>;
  let files: readonly ChangedFile[];
  let run: ReturnType<typeof runSpy>;
  const runSpy = () => vi.spyOn(vscode.commands, 'executeCommand');
  const changesBetween = vi.fn(
    async () => ({ ok: true, value: files }) as const,
  );
  beforeEach(async () => {
    files = FILES;
    changesBetween.mockClear();
    run = runSpy();
    review = reviewSetup({
      openDiff: async () => ({ ok: true, value: diffOf(files) }),
      changesBetween,
    });
  });
  afterEach(() => {
    review.reviewer.dispose();
    vi.restoreAllMocks();
    resetHost();
  });

  const requests = () =>
    run.mock.calls
      .filter(([command]) => command === '_workbench.openMultiDiffEditor')
      .map(([, one]) => one as Request);
  const namesOf = ({ resources }: Request) =>
    resources.map(({ modifiedUri }) => modifiedUri.path.slice(6)).join(' ');
  /** Opens them, and gives what VS Code was asked for last. */
  const openAll = async () => {
    await review.reviewer.openAll();
    return requests().at(-1)!;
  };
  const press = (path: string) => review.press({ kind: 'open', of: '', path });

  it('are the first ones, or those around the file that was pressed last, and say which', async () => {
    await review.read();
    const first = await openAll();
    expect([first.title, namesOf(first)]).toEqual([
      '#2 · 1–3 of 6 · Work',
      'a b c',
    ]);
    expect(first.multiDiffSourceUri.scheme).toBe(NAMED);
    await press('b');
    await press('e');
    const around = await openAll();
    expect([around.title, namesOf(around)]).toEqual([
      ...['#2 · 4–6 of 6 · Work', 'd e f'],
    ]);
    // VS Code would show the first tab again for the same address.
    expect(String(around.multiDiffSourceUri)).not.toBe(
      String(first.multiDiffSourceUri),
    );
  });

  it('are opened once the button turns, and it hears of how many and whether they were', async () => {
    expect(await review.reviewer.openAll()).toBe(false);
    await review.read();
    const before = Promise.withResolvers<void>();
    const beforeOpening = vi.fn(() => before.promise);
    const opening = review.reviewer.openAll(beforeOpening);
    await vi.waitFor(() => expect(beforeOpening).toHaveBeenCalledWith(3));
    expect(requests()).toEqual([]);
    before.resolve();
    expect(await opening).toBe(true);
    expect(requests()).toHaveLength(1);
  });

  it('are all of them up to the limit, without a button', async () => {
    files = FILES.slice(0, 3);
    await review.read();
    await review.reviewer.openAll();
    expect(requests()).toEqual([]);
    const [, title, rows] =
      run.mock.calls.find(([command]) => command === 'vscode.changes') ?? [];
    expect([title, rows]).toEqual([
      '#2 Work',
      expect.objectContaining({ length: 3 }),
    ]);
  });

  it('are opened page by page by the buttons, in the place of the tab, also by a window that knows nothing else', async () => {
    await review.read();
    const { multiDiffSourceUri, title } = await openAll();
    const group = { viewColumn: 1, isActive: true, tabs: [] as unknown[] };
    const tab = {
      ...{ label: `${title} (3 files)`, isPreview: false, isPinned: false },
      group,
    };
    group.tabs = [tab];
    host.tabGroups.activeTabGroup = { activeTab: tab, tabs: [tab] };
    const closed = vi.spyOn(vscode.window.tabGroups, 'close');
    const another = reviewSetup({ changesBetween });
    run.mockClear();
    // VS Code hands over a copy of it.
    const { query, scheme } = multiDiffSourceUri;
    // Its button hears of how many before VS Code is asked for them.
    const beforeOpening = vi.fn(async () => expect(requests()).toEqual([]));
    const { reviewer } = another;
    expect(
      await reviewer.openOtherFiles('next', { query, scheme }, beforeOpening),
    ).toBe(true);
    expect(beforeOpening.mock.calls).toEqual([[3]]);
    expect(requests().map((one) => [one.title, namesOf(one)])).toEqual([
      ['#2 · 4–6 of 6 · Work', 'd e f'],
    ]);
    expect(closed.mock.calls).toEqual([[tab, true]]);
    expect(changesBetween.mock.calls[0]?.slice(0, 2)).toEqual([
      ...[WORKTREE, { base: BASE, head: HEAD }],
    ]);
    const second = requests().at(-1)!.multiDiffSourceUri;
    expect(second.scheme).toBe(NAMED);
    await reviewer.openOtherFiles('previous', second);
    expect(namesOf(requests().at(-1)!)).toBe('a b c');
    reviewer.dispose();
  });

  it('are reached to the last one, each page from the address of the one before', async () => {
    files = [...'abcdefghi'].map((name) => changed(name));
    await review.read();
    let { multiDiffSourceUri: asked } = await openAll();
    const turn = async (way: 'next' | 'previous') => {
      expect(await review.reviewer.openOtherFiles(way, asked)).toBe(true);
      const { multiDiffSourceUri, title } = requests().at(-1)!;
      asked = multiDiffSourceUri;
      return title;
    };
    expect([await turn('next'), await turn('next')]).toEqual([
      ...['#2 · 4–6 of 9 · Work', '#2 · 7–9 of 9 · Work'],
    ]);
    expect(await turn('previous')).toBe('#2 · 4–6 of 9 · Work');
  });

  it('are not opened when the filters hide all by now, which is said', async () => {
    const told = vi.spyOn(vscode.window, 'showInformationMessage');
    const cut = { root: '/repo', base: BASE, head: HEAD, title: '#2 Work' };
    files = [changed('a.md'), changed('b.md')];
    const query = JSON.stringify({
      ...{ ...cut, filters: ['Hide docs'], page: PAGE },
    });
    const asked = { scheme: NAMED, query };
    expect(await review.reviewer.openOtherFiles('next', asked)).toBe(false);
    expect(requests()).toEqual([]);
    expect(told.mock.calls).toEqual([
      [
        'There is nothing to compare on that side: its files are hidden by a filter or are submodules.',
      ],
    ]);
  });

  it('leave out by the buttons what the filters hid', async () => {
    files = [...FILES, changed('g.md')];
    await review.read();
    await review.press({ kind: 'hide', name: 'Hide docs', isOn: true });
    const { multiDiffSourceUri, title } = await openAll();
    expect(title).toBe('#2 · 1–3 of 6 · Work');
    await review.reviewer.openOtherFiles('next', multiDiffSourceUri);
    const last = requests().at(-1)!;
    expect([last.title, namesOf(last)]).toEqual([
      ...['#2 · 4–6 of 6 · Work', 'd e f'],
    ]);
  });

  it.each([
    ['its repository is gone', { root: '/other' }],
    ['its commits are gone', {}],
  ])('open nothing and say so when %s', async (_, other) => {
    const told = vi.spyOn(vscode.window, 'showInformationMessage');
    changesBetween.mockResolvedValueOnce({
      ...{ ok: false, error: { kind: 'cancelled' } },
    } as never);
    const cut = {
      root: '/repo',
      base: BASE,
      head: HEAD,
      title: 'T',
      filters: [],
      page: PAGE,
    };
    const query = JSON.stringify({ ...cut, ...other });
    const asked = { scheme: NAMED, query };
    expect(await review.reviewer.openOtherFiles('next', asked)).toBe(false);
    expect(told.mock.calls).toEqual([
      [
        'The files of this comparison were not found. Open its pull request again in Plumbline Review.',
      ],
    ]);
    expect(requests()).toEqual([]);
  });

  it.each<[string, unknown]>([
    ['nothing', undefined],
    ['no JSON', { scheme: NAMED, query: '{' }],
    ['no object', { scheme: NAMED, query: 'null' }],
    ...[
      ['another address', {}, 'file'],
      ['no folder', { root: '' }],
      ['a folder that no system has', { root: '/a\0b' }],
      ['an option for a commit', { head: '--all' }],
      ['a name for the other commit', { base: 'main' }],
      ['no title', { title: 1 }],
      ['no filters', { filters: 'all' }],
      ['a filter that is no name', { filters: [1] }],
      ['no open files', { page: null }],
    ].map(([what, wrong, scheme = NAMED]): [string, unknown] => [
      String(what),
      {
        scheme,
        query: JSON.stringify({
          ...{ root: '/repo', base: BASE, head: HEAD, title: 'T', filters: [] },
          page: PAGE,
          ...(wrong as object),
        }),
      },
    ]),
  ])('are not looked for with %s', async (_, asked) => {
    const told = vi.spyOn(vscode.window, 'showInformationMessage');
    run.mockClear();
    await review.reviewer.openOtherFiles('next', asked);
    expect(changesBetween).not.toHaveBeenCalled();
    expect([run.mock.calls, told.mock.calls]).toEqual([[], []]);
  });
});
