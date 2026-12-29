// filid:contract AC-commit-details-files
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import type {
  CommitFile,
  CommitFiles,
} from '@plumbline/core/tools/blame-engine/history';
import {
  fakeDependencies,
  WORKTREE,
} from '#vscode/__tests__/helpers/fakeDependencies';
import { SIDE_BAR_POLICY } from '../constants/policy';
import type { FileNode } from '../types/filesModel';
import { createChangedFiles } from '../lib/files/createChangedFiles';
import { createSelection } from '../lib/selection/createSelection';
import { fileOf } from './helpers/facts';
import {
  drawComparison,
  showComparison,
} from '#vscode/__tests__/helpers/drawnComparison';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const [A, B] = ['a'.repeat(40), 'b'.repeat(40)];
const PARENT = 'c'.repeat(40);
const subject = (commit: string) =>
  ({ kind: 'commit', worktree: WORKTREE, commit }) as const;
const at = (path: string, more: Partial<CommitFile> = {}): CommitFile => ({
  ...fileOf('modified'),
  ...{ path, additions: 3, deletions: 1 },
  ...more,
});

describe('the list of the changed files', () => {
  afterEach(() => vi.restoreAllMocks());

  /**
   * A list over reads that a test answers by hand.
   * @param opened - The files that git tells when the commit is opened; it cannot read them without.
   */
  const setup = (isVisible = true, opened?: readonly CommitFile[]) => {
    const { deps } = fakeDependencies(A);
    const readFiles = async () => {
      const files = opened ?? [];
      const value = { parent: PARENT, files, total: files.length };
      return { ok: true, value } as const;
    };
    const treeView: Partial<vscode.TreeView<FileNode>> & {
      visible: boolean;
    } = {
      visible: isVisible,
      onDidChangeVisibility: () => ({ dispose: () => undefined }),
      dispose: () => undefined,
    };
    const create = vi
      .spyOn(vscode.window, 'createTreeView')
      .mockReturnValue(treeView as vscode.TreeView<unknown>);
    const marks = vi.spyOn(vscode.window, 'registerFileDecorationProvider');
    const run = vi.spyOn(vscode.commands, 'executeCommand');
    const asked: string[] = [];
    const answers = new Map<string, (files?: CommitFiles) => void>();
    const selection = createSelection();
    const state = {
      ...{ isWanted: false, ends: 0, isList: false },
      /** What answers the read of a commit that was asked for last. */
      answer: (commit: string) => answers.get(commit)!,
    };
    const list = createChangedFiles(
      {
        ...deps,
        ...(opened && { history: { ...deps.history, readFiles } }),
        filesView: () => ({ isList: state.isList, isCompact: true }),
      },
      {
        of: ({ commit }) => {
          asked.push(commit);
          return new Promise((done) => answers.set(commit, done));
        },
        end: () => (state.ends += 1),
        forget: () => undefined,
        dispose: () => undefined,
      },
      selection,
      () => state.isWanted,
    );
    const provider = create.mock.calls[0]![1]
      .treeDataProvider as vscode.TreeDataProvider<FileNode>;
    /** The files' rows, with what stands beside each name. */
    const rows = async () => {
      const nodes = (await provider.getChildren()) ?? [];
      const items = await Promise.all(nodes.map(provider.getTreeItem));
      return items.map((item) => ({
        text: `${item.label} ${item.description}`,
        mark: item.resourceUri?.query,
        ...(String(item.tooltip).includes('\n') && {
          tooltip: String(item.tooltip),
        }),
        command: item.command?.command,
        argument: item.command?.arguments?.[0],
      }));
    };
    const show = async (listed: Partial<CommitFiles>) => {
      selection.follow(subject(A), 'f#1');
      const drawing = list.draw();
      const { files = [] } = listed;
      answers.get(A)?.({ files, total: files.length, ...listed });
      await drawing;
    };
    return {
      ...{ answers, asked, list, marks, provider, rows, run },
      ...{ selection, show, state, view: treeView },
    };
  };

  it('shows its progress again once it is back in sight', async () => {
    const { list, selection, view } = setup();
    const progress = vi.spyOn(vscode.window, 'withProgress');
    const see = async (isSeen: boolean) => {
      Object.assign(view, { visible: isSeen });
      await list.draw();
    };
    selection.follow({ kind: 'running' }, 'f#1');
    await see(true);
    expect(progress).toHaveBeenCalledTimes(1);
    await see(true);
    expect(progress).toHaveBeenCalledTimes(1);
    await see(false);
    await see(true);
    expect(progress).toHaveBeenCalledTimes(2);
  });

  it('tells of each file what became of it, and opens only what has a text', async () => {
    const { list, rows, run, show, view } = setup();
    await show({
      parent: PARENT,
      files: [
        at('a.ts'),
        at('n.ts', { status: 'renamed', oldPath: 'old/n.ts' }),
        at('p.png', { additions: undefined, deletions: undefined }),
        at('q.txt', {
          ...{ additions: undefined, deletions: undefined, isUncounted: true },
        }),
        at('lib', { oldMode: '160000', newMode: '160000' }),
      ],
    });
    const row = (text: string, mark: string, path: string) => ({
      ...{ text, mark, command: 'changed-file' },
      argument: { commit: A, path },
    });
    expect(await rows()).toEqual([
      row('a.ts +3 −1', 'M', 'a.ts'),
      row('n.ts +3 −1 ← old/n.ts', 'R', 'n.ts'),
      row('p.png binary', 'M', 'p.png'),
      // Nothing is known of its contents, so it is not called a binary file.
      {
        ...row('q.txt ', 'M', 'q.txt'),
        tooltip: 'q.txt\nIts line counts are not in this clone.',
      },
      { text: 'lib submodule', mark: 'M', command: undefined },
    ]);
    expect([view.title, view.message]).toEqual([
      'Changed Files (5)',
      undefined,
    ]);
    run.mockClear();
    await list.open({ commit: A, path: 'n.ts' });
    const [command, left, right, title] = run.mock.calls[0] ?? [];
    expect([command, title]).toEqual([
      'vscode.diff',
      'n.ts (ccccccc ↔ aaaaaaa)',
    ]);
    expect(String(left)).toContain('old/n.ts');
    expect(String(right)).toContain(A);
    run.mockClear();
    for (const wrong of [
      { commit: B, path: 'a.ts' },
      { commit: A, path: 'b.ts' },
      { commit: A, path: 'lib' },
      'a.ts',
      undefined,
    ]) {
      await list.open(wrong);
    }
    expect(run).not.toHaveBeenCalled();
  });

  it('is drawn as a list or as a tree without another read', async () => {
    const { asked, list, rows, show, state } = setup();
    await show({ parent: PARENT, files: [at('src/a.ts'), at('b.ts')] });
    const texts = async () => (await rows()).map(({ text }) => text);
    expect(await texts()).toEqual(['src undefined', 'b.ts +3 −1']);
    state.isList = true;
    list.viewChanged();
    expect(await texts()).toEqual(['a.ts src · +3 −1', 'b.ts +3 −1']);
    expect(asked).toEqual([A]);
  });

  it('shows a name of others as one line that reads as it is', async () => {
    const { list, provider, run, show } = setup();
    // It turns the direction of writing, so that the end reads as another kind of file.
    const turn = String.fromCodePoint(0x202e);
    const path = `a${turn}\nb.ts`;
    const file = at(path, { status: 'renamed', oldPath: `${path}.old` });
    await show({ parent: PARENT, files: [file] });
    const [node] = (await provider.getChildren()) ?? [];
    const item = await provider.getTreeItem(node!);
    await list.open({ commit: A, path });
    const title = run.mock.calls.at(-1)?.[3];
    for (const text of [item.label, item.description, item.tooltip, title]) {
      expect(text).not.toContain(turn);
      expect(text).not.toContain('\n');
      expect(text).toContain('a b.ts');
    }
  });

  it('has an empty side for a file that is new or gone', async () => {
    const { list, run, show } = setup();
    const files = [
      at('new.ts', { status: 'added' }),
      at('gone.ts', { status: 'deleted' }),
    ];
    await show({ parent: PARENT, files });
    run.mockClear();
    await list.open({ commit: A, path: 'new.ts' });
    await list.open({ commit: A, path: 'gone.ts' });
    expect(run.mock.calls.map((call) => call[3])).toEqual([
      'new.ts (empty ↔ aaaaaaa)',
      'gone.ts (ccccccc ↔ empty)',
    ]);
  });

  it.each<[string, Partial<CommitFiles>, RegExp]>([
    ['cut', { files: [at('a')], total: 1234 }, /^Only the first 1 of 1,234 /],
    ['empty', {}, /^This commit changed no files\.$/],
    [
      'without a parent',
      { files: [at('a')], parentIsMissing: true },
      /^This clone has/,
    ],
  ])('says above a list that is %s why it is so', async (_, listed, note) => {
    const { rows, show, view } = setup();
    await show(listed);
    expect(view.message).toMatch(note);
    if (listed.parentIsMissing) {
      expect(await rows()).toMatchObject([{ text: 'a ', mark: '' }]);
    }
  });

  it('is read only while it or the number at its head can be seen', async () => {
    const { asked, list, selection, state, view } = setup(false);
    selection.follow(subject(A), 'f#1');
    void list.draw();
    expect([asked, state.ends]).toEqual([[], 1]);
    state.isWanted = true;
    void list.draw();
    expect(asked).toEqual([A]);
    state.isWanted = false;
    view.visible = true;
    void list.draw();
    expect(asked).toEqual([A, A]);
    selection.follow({ kind: 'uncommitted' }, 'f#1');
    void list.draw();
    expect(state.ends).toBe(2);
  });

  it('is read again for the lines once it comes into sight, and keeps the names until they are there', async () => {
    vi.useFakeTimers();
    const progress = vi.spyOn(vscode.window, 'withProgress');
    const { answers, asked, list, rows, show, state, view } = setup(false);
    state.isWanted = true;
    const uncounted = { additions: undefined, deletions: undefined };
    await show({ files: [at('a', { ...uncounted, isUncounted: true })] });
    await list.draw();
    expect([view.title, list.isVisible(), asked]).toEqual([
      ...['Changed Files (1)', false],
      [A],
    ]);
    view.visible = true;
    const drawing = list.draw();
    expect([list.isVisible(), asked]).toEqual([true, [A, A]]);
    await vi.advanceTimersByTimeAsync(SIDE_BAR_POLICY.staleMs);
    // They are not missing in this clone, as the tooltip of another list says.
    expect(await rows()).toEqual([
      expect.not.objectContaining({ tooltip: expect.anything() }),
    ]);
    expect(await rows()).toMatchObject([{ text: 'a ' }]);
    expect(progress).toHaveBeenCalledTimes(1);
    answers.get(A)?.({ files: [at('a')], total: 1 });
    await drawing;
    expect(await rows()).toMatchObject([{ text: 'a +3 −1' }]);
    await list.draw();
    view.visible = false;
    await list.draw();
    expect(asked).toEqual([A, A]);
    expect(vi.getTimerCount()).toBe(0);
    vi.useRealTimers();
  });

  it('shows the names that were being read when it came into sight, and ends its progress when it is folded again', async () => {
    vi.useFakeTimers();
    const { list, rows, selection, state, view } = setup(false);
    const waits: ((files?: CommitFiles) => void)[] = [];
    let bars = 0;
    vi.spyOn(vscode.window, 'withProgress').mockImplementation(
      async (_, task) => {
        bars += 1;
        await task({ report: () => undefined }, {} as vscode.CancellationToken);
        bars -= 1;
        return undefined as never;
      },
    );
    selection.follow(subject(A), 'f#1');
    state.isWanted = true;
    const names = list.draw();
    waits.push(state.answer(A));
    view.visible = true;
    const lines = list.draw();
    waits.push(state.answer(A));
    waits[0]?.({ files: [at('a', { isUncounted: true })], total: 1 });
    await names;
    expect(await rows()).toEqual([
      expect.not.objectContaining({ tooltip: expect.anything() }),
    ]);
    await vi.advanceTimersByTimeAsync(SIDE_BAR_POLICY.staleMs);
    expect([bars, await rows()]).toMatchObject([1, [{ text: 'a ' }]]);
    view.visible = false;
    await list.draw();
    await vi.advanceTimersByTimeAsync(0);
    expect([bars, vi.getTimerCount()]).toEqual([0, 0]);
    waits[1]?.({ files: [at('a')], total: 1 });
    await lines;
    vi.useRealTimers();
  });

  it('shows no names that come after the lines, or for a commit that was left', async () => {
    const { list, rows, selection, state, view } = setup(false);
    const begin = async (commit: string) => {
      selection.follow(subject(commit), 'f#1');
      view.visible = false;
      state.isWanted = true;
      const names = list.draw();
      const answerNames = state.answer(commit);
      view.visible = true;
      const lines = list.draw();
      return { names, answerNames, lines };
    };
    const listed = (path: string, more = {}) => ({
      ...{ files: [at(path, more)], total: 1 },
    });
    const first = await begin(A);
    state.answer(A)(listed('a'));
    await first.lines;
    first.answerNames(listed('a', { isUncounted: true }));
    await first.names;
    expect(await rows()).toMatchObject([{ text: 'a +3 −1' }]);
    const second = await begin(B);
    selection.follow(subject(A), 'f#2');
    second.answerNames(listed('b', { isUncounted: true }));
    await second.names;
    expect(await rows()).toMatchObject([{ text: 'a +3 −1' }]);
    list.dispose();
  });

  it('keeps the names when the lines cannot be read, and waits no longer', async () => {
    vi.useFakeTimers();
    const { answers, list, rows, show, state, view } = setup(false);
    let isWaiting = false;
    vi.spyOn(vscode.window, 'withProgress').mockImplementation(
      async (_, task) => {
        isWaiting = true;
        await task({ report: () => undefined }, {} as vscode.CancellationToken);
        isWaiting = false;
        return undefined as never;
      },
    );
    state.isWanted = true;
    await show({ files: [at('a', { isUncounted: true })] });
    view.visible = true;
    const drawing = list.draw();
    await vi.advanceTimersByTimeAsync(SIDE_BAR_POLICY.staleMs);
    expect(isWaiting).toBe(true);
    answers.get(A)?.(undefined);
    await drawing;
    await vi.advanceTimersByTimeAsync(0);
    expect([isWaiting, vi.getTimerCount()]).toEqual([false, 0]);
    expect(await rows()).toMatchObject([{ text: 'a ' }]);
    vi.useRealTimers();
  });

  it('follows the commit, and never shows an older answer', async () => {
    const { answers, asked, list, rows, run, selection, show, view } = setup();
    await show({ files: [at('a')] });
    await list.draw();
    expect(asked).toEqual([A]);
    selection.follow(subject(B), 'f#1');
    const older = list.draw();
    selection.follow({ kind: 'uncommitted' }, 'f#1');
    await list.draw();
    answers.get(B)?.({ files: [at('b')], total: 1 });
    await older;
    expect([await rows(), view.message]).toEqual([[], 'Not committed yet']);
    expect(run.mock.calls.at(-1)).toEqual([
      ...['setContext', 'plumbline.changedFilesHasCommit', false],
    ]);
  });

  it('says that the files could not be read, and still opens the commit', async () => {
    const { answers, list, run, selection, view } = setup();
    const opened = vi.spyOn(vscode.workspace, 'openTextDocument');
    selection.follow(subject(A), 'f#1');
    const drawing = list.draw();
    answers.get(A)?.(undefined);
    await drawing;
    expect(view.message).toMatch(/^git could not read the files/);
    expect(run.mock.calls.at(-1)?.[2]).toBe(true);
    await list.openAll();
    expect(String(opened.mock.calls[0]?.[0])).toContain(A);
  });

  it('opens the commit at the line of the cursor, also when another one has the same commit', async () => {
    const files = [at('a'), at('b')];
    const { list, run, selection, show } = setup(true, files);
    await show({ parent: PARENT, files });
    const place = { path: 'b', line: 3 };
    selection.follow({ ...subject(A), place }, 'f#2');
    await list.draw();
    run.mockClear();
    showComparison(`${A.slice(0, 7)} ${A.slice(0, 4)}`);
    // Its button hears of how many before VS Code is asked for them.
    const beforeOpening = vi.fn(async () => expect(run).not.toHaveBeenCalled());
    expect(await list.openAll(beforeOpening)).toBe(true);
    expect(beforeOpening.mock.calls).toEqual([[2]]);
    await drawComparison(run);
    expect(run.mock.calls[1]?.[1]).toMatchObject({
      reveal: {
        modifiedUri: { path: '/repo/b' },
        range: { startLineNumber: 3 },
      },
    });
  });

  it('is emptied when a commit takes long, with progress', async () => {
    vi.useFakeTimers();
    const progress = vi.spyOn(vscode.window, 'withProgress');
    const { answers, list, rows, selection, show } = setup();
    await show({ files: [at('a')] });
    selection.follow(subject(B), 'f#1');
    void list.draw();
    await vi.advanceTimersByTimeAsync(100);
    // A redraw, as for a pull request that arrived, does not start the wait anew.
    void list.draw();
    await vi.advanceTimersByTimeAsync(49);
    expect(await rows()).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(await rows()).toEqual([]);
    expect(progress).toHaveBeenCalledTimes(1);
    answers.get(B)?.({ files: [at('b')], total: 1 });
    await vi.advanceTimersByTimeAsync(0);
    expect(await rows()).toHaveLength(1);
    void list.draw();
    list.dispose();
    expect(vi.getTimerCount()).toBe(0);
    vi.useRealTimers();
  });

  it('is read again after a change of the repository, and stays in sight meanwhile', async () => {
    const { answers, asked, list, rows, show } = setup();
    await show({ files: [at('a')], parentIsMissing: true });
    list.forget({ ...WORKTREE, gitDir: '/other' });
    expect(asked).toEqual([A]);
    list.forget(WORKTREE);
    expect(asked).toEqual([A, A]);
    await new Promise((done) => setTimeout(done, SIDE_BAR_POLICY.staleMs + 20));
    expect(await rows()).toMatchObject([{ mark: '' }]);
    answers.get(A)?.({ files: [at('a')], total: 1 });
    await Promise.resolve();
    await Promise.resolve();
    expect(await rows()).toMatchObject([{ mark: 'M' }]);
    await list.draw();
    expect(asked).toEqual([A, A]);
  });

  it('marks only the addresses of its own rows', () => {
    const { marks } = setup();
    const provider = marks.mock.calls[0]![0];
    const mark = (scheme: string, query: string) =>
      provider.provideFileDecoration(
        vscode.Uri.from({ scheme, path: '/a', query }),
        {} as vscode.CancellationToken,
      );
    expect(mark('plumbline-changed-file', 'R')).toMatchObject({
      badge: 'R',
      tooltip: 'renamed',
    });
    expect(mark('plumbline-changed-file', '')).toBeUndefined();
    expect(mark('file', 'R')).toBeUndefined();
  });
});
