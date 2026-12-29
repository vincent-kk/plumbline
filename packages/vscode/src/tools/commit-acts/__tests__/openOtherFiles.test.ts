// filid:contract AC-commit-acts-rest
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import type { CommitFile } from '@plumbline/core/tools/blame-engine/history';
import {
  fakeDependencies,
  WORKTREE,
} from '#vscode/__tests__/helpers/fakeDependencies';
import { resetHost, window } from '#vscode/__tests__/helpers/fakeVscode';
import { readCutCommit } from '../lib/files/cutCommitUri';
import { openCommit } from '../lib/openCommit';
import { openOtherFiles } from '../lib/openOtherFiles';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));
vi.mock('#vscode/tools/revisions/constants/openedFilesMax', () => ({
  OPENED_FILES_MAX: 2,
}));

const COMMIT = 'c'.repeat(40);
const OTHER = 'd'.repeat(40);
const BUTTON = 'plumbline-cut-commit';
/** Which files are open. */
const PAGE = { start: 0, end: 2, total: 5 };
interface Request {
  readonly title: string;
  readonly multiDiffSourceUri: vscode.Uri;
  readonly resources: { modifiedUri: vscode.Uri }[];
}

describe('the files of a commit that its tab lacks', () => {
  const spies = () => ({
    run: vi.spyOn(vscode.commands, 'executeCommand'),
    told: vi.spyOn(vscode.window, 'showInformationMessage'),
  });
  let run: ReturnType<typeof spies>['run'];
  let told: ReturnType<typeof spies>['told'];
  beforeEach(() => {
    ({ run, told } = spies());
  });
  afterEach(() => {
    vi.restoreAllMocks();
    resetHost();
  });

  /** What reads commits of files that are called by their letters; `S` is a submodule. */
  const setup = (letters = 'abcde') => {
    const { deps } = fakeDependencies(COMMIT);
    const files = [...letters].map((path): CommitFile => ({
      ...{ status: 'modified', path, oldMode: '100644' },
      newMode: path === 'S' ? '160000' : '100644',
      ...{ oldId: OTHER, newId: COMMIT },
    }));
    const readFiles = vi.fn<typeof deps.history.readFiles>(async () => ({
      ok: true,
      value: { parent: 'b'.repeat(40), files, total: files.length },
    }));
    return { ...deps, history: { ...deps.history, readFiles } };
  };
  /** The comparisons that were opened: their titles and files. */
  const requests = () =>
    run.mock.calls
      .filter(([command]) => command === '_workbench.openMultiDiffEditor')
      .map(([, one]) => one as Request);
  const filesOf = ({ resources }: Request) =>
    resources.map(({ modifiedUri }) => modifiedUri.path.slice(-1)).join('');
  /** Opens a commit and gives what a button of its tab would hand over. */
  const cut = async (
    deps: ReturnType<typeof setup>,
    commit = COMMIT,
    place: { path: string; line?: number } | undefined = { path: 'd', line: 3 },
  ) => {
    await openCommit(deps, { worktree: WORKTREE, commit, place });
    return requests().at(-1)!.multiDiffSourceUri;
  };

  it('have buttons at the tab of a commit that lacks some, also without a place', async () => {
    const deps = setup();
    const [first, second] = [await cut(deps), await cut(deps)];
    expect(requests().map(filesOf)).toEqual(['cd', 'cd']);
    expect([first.scheme, second.scheme]).toEqual([BUTTON, BUTTON]);
    // VS Code would show the first tab again for the same address.
    expect(String(first)).not.toBe(String(second));
    await openCommit(deps, { worktree: WORKTREE, commit: COMMIT });
    expect(requests().at(-1)?.multiDiffSourceUri.scheme).toBe(BUTTON);
  });

  it('have none at the tab of a commit with all of its files', async () => {
    await cut(setup('ad'));
    expect(requests()[0]?.multiDiffSourceUri.scheme).toBe('multi-diff-editor');
  });

  it('are opened page by page to the end and back, from the first one of each on', async () => {
    const deps = setup();
    let asked = await cut(deps);
    expect(requests()[0]?.title).toBe('ccccccc · 3–4 of 5 · cccc');
    const seen: string[] = [];
    for (const way of ['next', 'previous', 'previous', 'next'] as const) {
      run.mockClear();
      // Its button hears of how many before VS Code is asked for them.
      const beforeOpening = vi.fn(async () => expect(requests()).toEqual([]));
      expect(await openOtherFiles(deps, way, asked, beforeOpening)).toBe(true);
      const [request] = requests();
      seen.push(`${request?.title.split(' · ')[1]} ${filesOf(request!)}`);
      expect(beforeOpening.mock.calls).toEqual([[filesOf(request!).length]]);
      expect(request).not.toHaveProperty('reveal');
      asked = request!.multiDiffSourceUri;
      expect(asked.scheme).toBe(BUTTON);
    }
    expect(seen).toEqual([
      ...['5 of 5 e', '3–4 of 5 cd', '1–2 of 5 ab', '3–4 of 5 cd'],
    ]);
    expect(deps.history.readFiles.mock.calls.at(-1)?.slice(0, 2)).toEqual([
      ...[WORKTREE, COMMIT],
    ]);
    // Only the first opening says of how many.
    expect(told).toHaveBeenCalledOnce();
  });

  it('are those of the tab whose button was pressed', async () => {
    const deps = setup();
    const [first, second] = [await cut(deps), await cut(deps, OTHER)];
    for (const asked of [first, second]) {
      await openOtherFiles(deps, 'next', asked);
    }
    expect(requests().map(({ title }) => title.slice(0, 7))).toEqual([
      ...['ccccccc', 'ddddddd', 'ccccccc', 'ddddddd'],
    ]);
  });

  it('are asked for in the worktree of the address, which is found again', async () => {
    const locate = vi.fn(async () => ({ ok: true, value: undefined }) as const);
    const deps = { ...setup(), locator: { locate } };
    const asked = await cut({ ...setup() });
    run.mockClear();
    expect(await openOtherFiles(deps, 'next', asked)).toBe(false);
    expect(locate).toHaveBeenCalledWith('/repo/any');
    expect(run).not.toHaveBeenCalled();
    expect(told).toHaveBeenLastCalledWith(
      'The repository of this commit was not found.',
    );
  });

  it('take the place of the tab that lacks them', async () => {
    const closed = vi.spyOn(vscode.window.tabGroups, 'close');
    const deps = setup();
    const asked = await cut(deps);
    const group = { viewColumn: 1, isActive: true, tabs: [] as unknown[] };
    const label = 'ccccccc · 3–4 of 5 · cccc (2 files)';
    const tab = { label, isPreview: false, isPinned: false, group };
    group.tabs = [tab];
    window.tabGroups.activeTabGroup = { activeTab: tab, tabs: [tab] };
    run.mockClear();
    await openOtherFiles(deps, 'previous', asked);
    expect(closed.mock.calls).toEqual([[tab, true]]);
    expect(requests().map(filesOf)).toEqual(['ab']);
  });

  it('are not opened when nothing there can be compared, which is said', async () => {
    const closed = vi.spyOn(vscode.window.tabGroups, 'close');
    const deps = setup('abcdS');
    const asked = await cut(deps);
    run.mockClear();
    expect(await openOtherFiles(deps, 'next', asked)).toBe(false);
    expect([requests(), closed.mock.calls]).toEqual([[], []]);
    expect(told).toHaveBeenLastCalledWith(
      'There is nothing to compare on that side: all its files are submodules.',
    );
  });

  it('are told of by the patch when git cannot read it any more', async () => {
    const shown = vi.spyOn(vscode.workspace, 'openTextDocument');
    const deps = setup();
    const asked = await cut(deps);
    deps.history.readFiles.mockResolvedValue({
      ...{ ok: false, error: { kind: 'cancelled' } },
    });
    await openOtherFiles(deps, 'next', asked);
    expect(String(shown.mock.calls[0]?.[0])).toContain('ccccccc.patch');
  });

  it.each<[string, unknown]>([
    ['nothing', undefined],
    [
      'another address',
      {
        ...{ scheme: 'file', path: '/a' },
        query: JSON.stringify({ root: '/repo', commit: COMMIT, page: PAGE }),
      },
    ],
    ...[
      ['no JSON', '{'],
      ['no object', '1'],
      ['nothing in it', 'null'],
      ['no folder', { commit: COMMIT }],
      ['an empty folder', { root: '', commit: COMMIT }],
      ['a folder that no system has', { root: '/a\0b', commit: COMMIT }],
      ['a name for a commit', { root: '/repo', commit: 'HEAD' }],
      ['an option for a commit', { root: '/repo', commit: '--all' }],
      ['a number for a commit', { root: '/repo', commit: 1 }],
      ['no open files', { root: '/repo', commit: COMMIT, page: {} }],
    ].map(([what, query]): [string, unknown] => [
      String(what),
      {
        ...{ scheme: BUTTON, path: '1' },
        query:
          typeof query === 'string'
            ? query
            : JSON.stringify({ page: PAGE, ...(query as object) }),
      },
    ]),
  ])('are not looked for with %s', async (_, asked) => {
    const deps = setup();
    await openOtherFiles(deps, 'next', asked);
    expect(deps.history.readFiles).not.toHaveBeenCalled();
    expect(run).not.toHaveBeenCalled();
    expect(told).not.toHaveBeenCalled();
  });

  it('are known by what the address tells and nothing else in it', () => {
    const query = JSON.stringify({
      ...{ root: '/repo', commit: COMMIT, page: PAGE, more: 1 },
    });
    expect(readCutCommit({ scheme: BUTTON, query })).toEqual({
      ...{ root: '/repo', commit: COMMIT, page: PAGE },
    });
  });
});
