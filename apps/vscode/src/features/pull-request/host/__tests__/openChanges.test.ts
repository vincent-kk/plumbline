// filid:contract AC-pr-review-open
import { afterEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import * as vscode from 'vscode';
import {
  fire,
  resetHost,
  window as host,
} from '#vscode/__tests__/helpers/fakeVscode';
import type { ChangedFile } from '@plumbline/features/pull-request/diff';
import {
  BASE,
  changed,
  diffOf,
  FACTS,
  HEAD,
  openedOf,
  reviewSetup,
} from './helpers/reviewSetup';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const hex = (text: string) => Buffer.from(text).toString('hex');

/** Says what a document's address names: `file <path>`, `<commit letter> <path>` or `empty`. */
const nameOf = (uri: unknown) => {
  if (uri === undefined) {
    return undefined;
  }
  const { scheme, path, query = '{}' } = uri as Record<string, string>;
  const {
    kind,
    commit,
    path: of,
  } = JSON.parse(query) as Record<string, string>;
  return scheme === 'file'
    ? `file ${path}`
    : kind === 'empty'
      ? 'empty'
      : `${commit?.[0]} ${Buffer.from(of ?? '', 'hex').toString()}`;
};

describe('a pressed file', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    resetHost();
  });
  /** Shows each comparison that is opened in front. */
  const showOpened = (
    run: MockInstance<typeof vscode.commands.executeCommand>,
  ) =>
    run.mockImplementation(async (command, left, right) => {
      if (command === 'vscode.diff') {
        const input = new vscode.TabInputTextDiff(
          ...([left, right] as [vscode.Uri, vscode.Uri]),
        );
        const activeTab = { input };
        host.tabGroups.activeTabGroup = { activeTab, tabs: [activeTab] };
        host.tabGroups.all = [host.tabGroups.activeTabGroup];
        fire('tabs', {});
      }
    });
  /** Opens a pull request of these files. */
  const opened = async (files: readonly ChangedFile[]) => {
    // Turns the letters after it round wherever it is shown.
    const title = `${String.fromCodePoint(0x202e)}${FACTS.title}`;
    const {
      press: hear,
      read: readPull,
      reviewer,
      state,
      told,
    } = reviewSetup({
      openDiff: async () => ({ ok: true, value: diffOf(files) }),
      openedPull: async (_repository, number) => ({
        ok: true,
        value: openedOf(number, { facts: { ...FACTS, number, title } }),
      }),
    });
    await readPull();
    const run = vi.spyOn(vscode.commands, 'executeCommand');
    /** Presses a file and says what its right side is and its title. */
    const press = async (name: string) => {
      run.mockClear();
      await hear({ kind: 'open', of: '', path: name });
      const [, , right, title] = run.mock.calls[0] ?? [];
      return [nameOf(right), title];
    };
    return { hear, reviewer, run, press, state, told };
  };

  it('opens both sides of its file, with their commits in the title', async () => {
    const { press, run } = await opened([changed('src/ü.txt')]);
    await press('src/ü.txt');
    const [command, left, right, title, options] = run.mock.calls[0] ?? [];
    // The page has the focus for the next file.
    expect(options).toMatchObject({ preserveFocus: true });
    expect([command, title]).toEqual([
      'vscode.diff',
      'src/ü.txt (bbbbbbb ↔ aaaaaaa)',
    ]);
    expect([nameOf(left), nameOf(right)]).toEqual([
      'b src/ü.txt',
      'a src/ü.txt',
    ]);
    expect(JSON.parse((left as vscode.Uri).query)).toEqual({
      kind: 'file',
      gitDir: '/repo/.git',
      commit: BASE,
      path: hex('src/ü.txt'),
      content: changed('src/ü.txt').oldId,
    });
  });

  it('can only be read on both sides, and leads to the file once its commit is checked out', async () => {
    const files = [changed('a'), changed('gone', { status: 'deleted' })];
    const { hear, press, reviewer, run, state } = await opened(files);
    showOpened(run);
    const left = () =>
      run.mock.calls
        .filter(([command]) => command === 'vscode.open')
        .map(([, uri]) => nameOf(uri));
    const told = vi.spyOn(vscode.window, 'showInformationMessage');
    const titled = ['a a', 'a (bbbbbbb ↔ aaaaaaa)'];
    state.isHere = true;
    expect(await press('a')).toEqual(titled);
    await reviewer.openComparedFile();
    expect([left(), told.mock.calls]).toEqual([['file /repo/a'], []]);
    // The branch is another one by now, and the comparison is still open.
    state.isHere = false;
    showOpened(run);
    await press('a');
    await reviewer.openComparedFile();
    expect(left()).toEqual([]);
    expect(told.mock.calls).toEqual([
      [
        expect.stringMatching(
          /^The commits of this comparison are not checked out\..+, or pull/,
        ),
      ],
    ]);
    told.mockClear();
    // The history that would tell is not in this clone.
    state.isHere = undefined;
    await reviewer.openComparedFile();
    expect([left(), told.mock.calls]).toEqual([
      [],
      [[expect.stringMatching(/^This clone is shallow.+--unshallow/)]],
    ]);
    state.isHere = true;
    // The user goes to another tab while git is asked.
    await press('a');
    const opening = reviewer.openComparedFile();
    host.tabGroups.activeTabGroup = { activeTab: undefined, tabs: [] };
    await opening;
    expect(left()).toEqual([]);
    // One that is not there any more, and one of a single commit, which is about the past.
    await press('gone');
    await reviewer.openComparedFile();
    await hear({ kind: 'commit', id: HEAD });
    await hear({ kind: 'open', of: HEAD, path: 'one.txt' });
    await reviewer.openComparedFile();
    expect(left()).toEqual([]);
  });

  it('opens all files at once', async () => {
    const files = [
      changed('new', { status: 'added' }),
      changed('gone', { status: 'deleted' }),
      changed('to', { status: 'renamed', oldPath: 'from' }),
      changed('sub', { oldMode: '000000', newMode: '160000' }),
    ];
    const { reviewer, run, press } = await opened(files);
    await reviewer.openAll();
    const [command, title, resources] = run.mock.calls[0] ?? [];
    expect([command, title]).toEqual(['vscode.changes', '#2 Work']);
    expect((resources as unknown[][]).map((row) => row.map(nameOf))).toEqual([
      ['file /repo/new', undefined, 'a new'],
      ['file /repo/gone', 'b gone', undefined],
      ['file /repo/to', 'b from', 'a to'],
    ]);
    expect(await press('gone')).toEqual(['empty', 'gone (bbbbbbb ↔ aaaaaaa)']);
  });

  it('opens nothing for a submodule, an unknown file or a hidden one', async () => {
    const files = [changed('sub', { newMode: '160000' }), changed('b.md')];
    const { hear, reviewer, run } = await opened(files);
    await hear({ kind: 'hide', name: 'Hide docs', isOn: true });
    for (const path of ['sub', 'b.md', 'other']) {
      await hear({ kind: 'open', of: '', path });
      // The files that are shown are those of all changes.
      await hear({ kind: 'open', of: HEAD, path });
    }
    await reviewer.openAll();
    const opening = run.mock.calls.filter(([name]) => name !== 'setContext');
    expect(opening).toEqual([]);
  });

  it('opens a file of a commit against its parent', async () => {
    const { hear, reviewer, run } = await opened([changed('a')]);
    await hear({ kind: 'commit', id: HEAD });
    run.mockClear();
    await hear({ kind: 'open', of: HEAD, path: 'one.txt' });
    const [, left, right, title] = run.mock.calls[0] ?? [];
    expect([nameOf(left), nameOf(right)]).toEqual(['b one.txt', 'a one.txt']);
    expect(title).toBe('one.txt (bbbbbbb ↔ aaaaaaa)');
    run.mockClear();
    await reviewer.openAll();
    expect(run.mock.calls[0]?.slice(0, 2)).toEqual([
      ...['vscode.changes', 'aaaaaaa One'],
    ]);
  });

  it('is told to the page while its comparison is in front', async () => {
    const { hear, press, run, told } = await opened([
      ...[changed('a'), changed('b')],
    ]);
    expect(told('opened')).toEqual({ kind: 'opened', of: '' });
    showOpened(run);
    await press('a');
    const { activeTab } = host.tabGroups.activeTabGroup;
    await press('b');
    expect(told('opened')).toEqual({ kind: 'opened', of: '', path: 'b' });
    host.tabGroups.activeTabGroup.activeTab = activeTab;
    fire('tabs', {});
    expect(told('opened')).toEqual({ kind: 'opened', of: '', path: 'a' });
    // It is still in front while the files of a commit are listed.
    await hear({ kind: 'commit', id: HEAD });
    expect(told('opened')).toEqual({ kind: 'opened', of: '', path: 'a' });
    host.tabGroups.activeTabGroup.activeTab = undefined;
    fire('tabs', {});
    expect(told('opened')).toEqual({ kind: 'opened', of: HEAD });
  });

  it('opens the page of the pull request', async () => {
    const { hear } = await opened([]);
    const browse = vi.spyOn(vscode.env, 'openExternal');
    await hear({ kind: 'website' });
    expect(String(browse.mock.calls[0]?.[0])).toBe(
      'https://github.com/up/r/pull/2',
    );
  });
});
