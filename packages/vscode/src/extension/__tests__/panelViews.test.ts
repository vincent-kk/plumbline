// filid:contract AC-extension-commit-details-views
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import type {
  BlameAnswer,
  BlameEngine,
} from '@plumbline/core/tools/blame-engine';
import { resolveCommitLink } from '#vscode/features/blame/lib/commands/resolveCommitLink';
import { createLenses } from '#vscode/extension/lib/lenses/createLenses';
import { fakeWebviewView } from '#vscode/features/commit-details/__tests__/helpers/fakeWebviewView';
import type { DocumentRecord } from '#vscode/features/blame/types/documentRecord';
import {
  answerOf,
  fakeDependencies,
  WORKTREE,
} from '#vscode/__tests__/helpers/fakeDependencies';
import { FakeEditor } from '#vscode/__tests__/helpers/fakeEditor';
import { FakeDocument } from '#vscode/__tests__/helpers/fakeDocument';
import { fakePullRequests } from '#vscode/tools/pull-words/__tests__/helpers/fakePullRequests';
import {
  fire,
  resetHost,
  showEditors,
} from '#vscode/__tests__/helpers/fakeVscode';
import { GRADE_TRACES } from '#vscode/tools/pull-words/__tests__/helpers/pullTraces';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const HEAD = 'a'.repeat(40);
const OLD = 'b'.repeat(40);
const ZERO = '0'.repeat(40);
/** Line 1 of `HEAD`, line 2 of `OLD`, line 3 not committed. */
const THREE: BlameAnswer = {
  ...answerOf(HEAD, 3),
  blame: {
    lineCount: 3,
    groups: [HEAD, OLD, ZERO].map((commit, i) => ({
      commit,
      origLine: 1,
      finalLine: i + 1,
      count: 1,
    })),
  },
};

const entryOf = (commit: string, summary: string) => ({
  ...{ commit, summary, authorName: 'Ann', path: 'a.txt' },
  ...{ authorEmail: 'ann@example.invalid', authorTime: 1_800_000_000 },
});

describe('the views of the side bar', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    resetHost();
  });

  /** Lenses over a file of three lines, with the views' providers. */
  const setup = async (engine: Partial<BlameEngine> = {}) => {
    /** `Changed Files` is folded at first. */
    const list = { isUnfolded: false, lines: [] as (boolean | undefined)[] };
    vi.spyOn(vscode.window, 'createTreeView').mockImplementation(
      (id) =>
        ({
          get visible() {
            return id !== 'plumbline.changedFiles' || list.isUnfolded;
          },
          onDidChangeVisibility: () => ({ dispose: () => undefined }),
          dispose: () => undefined,
        }) as unknown as vscode.TreeView<unknown>,
    );
    const fake = fakeDependencies(HEAD);
    const pulls = fakePullRequests();
    /** Which histories were read, in their order. */
    const histories: string[] = [];
    const setting = { showAuthorPicture: true };
    const reads: string[] = [];
    const editor = new FakeEditor(new FakeDocument('/repo/a.txt', '1\n2\n3\n'));
    showEditors([editor]);
    const lenses = createLenses({
      ...fake.deps,
      pullRequests: pulls.pullRequests,
      hoverSettings: () => setting,
      engine: { ...fake.deps.engine, ...engine },
      history: {
        ...fake.deps.history,
        readFiles: async (_wt, commit, _limit, options) => {
          reads.push(commit);
          list.lines.push(options?.countsLines);
          // Another number each time, by which a view shows which answer it has.
          return { ok: true, value: { files: [], total: reads.length } };
        },
        // As git does, it is over as soon as nobody waits for it any more.
        readBody: (_wt, _commit, signal) =>
          new Promise((done) => {
            setTimeout(() => done({ ok: true, value: 'T\n\nWhy' }), 10);
            signal?.addEventListener('abort', () =>
              done({ ok: false, error: { kind: 'cancelled' } }),
            );
          }),
        list: async (_wt, _head, _path, _limit, options) => {
          histories.push('file');
          expect(options).toMatchObject({ background: true });
          return {
            ok: true,
            value: { entries: [entryOf(OLD, 'all')], truncated: true },
          };
        },
        readLines: async (_wt, { commit, line }) => {
          histories.push('line');
          const text = `line ${commit.slice(0, 4)}:${line}`;
          return {
            ok: true,
            value: { entries: [entryOf(commit, text)], truncated: false },
          };
        },
      },
    });
    await vi.advanceTimersByTimeAsync(0);
    return {
      ...{ fake, pulls, histories, reads, setting, editor, lenses, list },
    };
  };
  const moveTo = async (editor: FakeEditor, line: number) => {
    editor.selection = new vscode.Selection(line, 0, line, 0);
    fire('selection', { textEditor: editor });
    await vi.advanceTimersByTimeAsync(100);
  };

  it('show what keeps a file from being blamed', async () => {
    const page = fakeWebviewView();
    const { lenses } = await setup({
      blameFile: async () => ({
        ok: false,
        error: { kind: 'deferred-partial-clone' },
      }),
    });
    page.open();
    await vi.advanceTimersByTimeAsync(100);
    expect(lenses.snapshot().sideBar.commitDetails).toMatchObject({
      text: 'Blame deferred',
    });
    lenses.dispose();
  });

  it('are drawn together after a move or an answer, and by no timer when idle', async () => {
    const { fake, pulls, editor, lenses, histories } = await setup();
    fake.calls[0]?.answer(THREE);
    await vi.advanceTimersByTimeAsync(400);
    const shown = () => {
      const { fileHistory, lineHistory } = lenses.snapshot().sideBar;
      return [fileHistory, lineHistory].map((all) =>
        all.map(({ text }) => text),
      );
    };
    expect(shown()).toEqual([
      ['all', 'Only the newest 200 commits are listed.'],
      ['line aaaa:1'],
    ]);
    await moveTo(editor, 1);
    await vi.advanceTimersByTimeAsync(200);
    // The cursor has not rested long enough; blame alone names the commit.
    expect([shown()[1], histories]).toEqual([['bbbb'], ['file', 'line']]);
    await vi.advanceTimersByTimeAsync(100);
    expect(shown()[1]).toEqual(['line bbbb:1']);
    expect(histories).toEqual(['file', 'line', 'line']);
    await vi.advanceTimersByTimeAsync(5000);
    const idle = vi.getTimerCount();
    pulls.changed(WORKTREE);
    // One of the side bar, one of the code lenses, one of the card in the status bar.
    expect(vi.getTimerCount()).toBe(idle + 3);
    lenses.dispose();
    expect(vi.getTimerCount()).toBe(idle);
  });

  it('read the history of a file again for another `HEAD`', async () => {
    const { fake, lenses, histories } = await setup();
    fake.calls[0]?.answer(THREE);
    await vi.advanceTimersByTimeAsync(400);
    expect(histories.filter((one) => one === 'file')).toHaveLength(1);
    fake.state.head = OLD;
    fake.change({ head: true });
    await vi.advanceTimersByTimeAsync(0);
    fake.calls.at(-1)?.answer(THREE);
    await vi.advanceTimersByTimeAsync(400);
    expect(histories.filter((one) => one === 'file')).toHaveLength(2);
    lenses.dispose();
  });

  it('wait for no blame behind another tab while a commit is pinned', async () => {
    const page = fakeWebviewView();
    const progress = vi.spyOn(vscode.window, 'withProgress');
    const { fake, lenses } = await setup();
    fake.calls[0]?.answer(THREE);
    page.open();
    await vi.advanceTimersByTimeAsync(400);
    lenses.pinCommitDetails(true);
    const before = progress.mock.calls.length;
    const other = new FakeEditor(new FakeDocument('/repo/b.txt', '1\n'));
    showEditors([other]);
    fire('visibleEditors', [other]);
    fire('activeEditor', other);
    await vi.advanceTimersByTimeAsync(300);
    const waits = progress.mock.results.slice(before);
    expect(waits.length).toBeGreaterThan(0);
    const { activeTabGroup } = vscode.window.tabGroups;
    Object.assign(activeTabGroup, { activeTab: {} });
    showEditors([]);
    fire('activeEditor', undefined);
    await vi.advanceTimersByTimeAsync(300);
    // Each progress bar ends with its promise.
    await Promise.all(waits.map(({ value }) => value as Promise<void>));
    expect(lenses.snapshot().sideBar.commitDetails).toMatchObject({
      key: HEAD,
    });
    Object.assign(activeTabGroup, { activeTab: undefined });
    lenses.dispose();
  });

  it('show a commit opened from a history until the cursor moves, and have it looked up', async () => {
    const page = fakeWebviewView();
    const { fake, pulls, editor, lenses } = await setup();
    fake.calls[0]?.answer(THREE);
    page.open();
    await vi.advanceTimersByTimeAsync(400);
    const run = vi.spyOn(vscode.commands, 'executeCommand');
    const row = { view: 'plumbline.fileHistory', commit: OLD };
    await lenses.history.openChange(row);
    await vi.advanceTimersByTimeAsync(300);
    const shown = () => lenses.snapshot().sideBar.commitDetails;
    expect(run.mock.calls.map(([command]) => command)).toContain('vscode.diff');
    expect(shown()).toMatchObject({ key: OLD });
    const watched = () =>
      pulls.calls.filter(([, view]) => view === 'plumbline.sideBar');
    expect(watched()).toEqual([['watch', 'plumbline.sideBar', OLD]]);
    pulls.changed(WORKTREE);
    await vi.advanceTimersByTimeAsync(300);
    expect(shown()).toMatchObject({ key: OLD });
    await moveTo(editor, 2);
    expect(shown()).toMatchObject({ text: 'Not committed yet' });
    expect(watched().at(-1)).toEqual(['unwatch', 'plumbline.sideBar']);
    const copied = vi.spyOn(vscode.env.clipboard, 'writeText');
    await lenses.history.copyCommitId(row);
    await lenses.history.copyCommitId({ ...row, commit: HEAD });
    expect(copied.mock.calls).toEqual([[OLD]]);
    lenses.dispose();
  });

  it('look at the cursor when the pin is taken off', async () => {
    const page = fakeWebviewView();
    const { fake, lenses } = await setup();
    fake.calls[0]?.answer(THREE);
    page.open();
    await vi.advanceTimersByTimeAsync(300);
    lenses.pinCommitDetails(true);
    // The blame of another file runs, and a tab covers it before that ends.
    const other = new FakeEditor(new FakeDocument('/repo/b.txt', '1\n'));
    showEditors([other]);
    fire('visibleEditors', [other]);
    fire('activeEditor', other);
    await vi.advanceTimersByTimeAsync(300);
    const { activeTabGroup } = vscode.window.tabGroups;
    Object.assign(activeTabGroup, { activeTab: {} });
    showEditors([]);
    fire('activeEditor', undefined);
    await vi.advanceTimersByTimeAsync(300);
    lenses.pinCommitDetails(false);
    expect(lenses.snapshot().sideBar.commitDetails.kind).toBe('empty');
    Object.assign(activeTabGroup, { activeTab: undefined });
    lenses.dispose();
  });

  it('stay as they are while a comparison covers the file', async () => {
    const page = fakeWebviewView();
    const { fake, lenses, histories } = await setup();
    fake.calls[0]?.answer(THREE);
    page.open();
    await vi.advanceTimersByTimeAsync(500);
    const shown = () => lenses.snapshot().sideBar.commitDetails;
    expect(shown()).toMatchObject({ kind: 'commit', key: HEAD });
    histories.length = 0;
    const { activeTabGroup } = vscode.window.tabGroups;
    Object.assign(activeTabGroup, { activeTab: {} });
    showEditors([]);
    fire('activeEditor', undefined);
    await vi.advanceTimersByTimeAsync(300);
    expect([shown().kind, histories]).toEqual(['commit', []]);
    expect(lenses.snapshot().sideBar.fileHistory).toHaveLength(2);
    Object.assign(activeTabGroup, { activeTab: undefined });
    fire('activeEditor', undefined);
    await vi.advanceTimersByTimeAsync(300);
    expect(shown().kind).toBe('empty');
    lenses.dispose();
  });

  it('are not covered while a file is in sight beside another tab', async () => {
    const page = fakeWebviewView();
    const { fake, editor, lenses } = await setup();
    fake.calls[0]?.answer(THREE);
    page.open();
    await vi.advanceTimersByTimeAsync(300);
    const { activeTabGroup } = vscode.window.tabGroups;
    Object.assign(activeTabGroup, { activeTab: {} });
    await moveTo(editor, 1);
    await vi.advanceTimersByTimeAsync(300);
    expect(lenses.snapshot().sideBar.commitDetails).toMatchObject({ key: OLD });
    Object.assign(activeTabGroup, { activeTab: undefined });
    lenses.dispose();
  });

  it('list the files of the commit in `Commit Details`, also of a pinned one and one shown again', async () => {
    const page = fakeWebviewView();
    const { fake, editor, lenses } = await setup();
    fake.calls[0]?.answer(THREE);
    page.open();
    await vi.advanceTimersByTimeAsync(300);
    const listed = () => {
      const { changedFiles } = lenses.snapshot().sideBar;
      return 'subject' in changedFiles && changedFiles.subject.commit;
    };
    expect(listed()).toBe(HEAD);
    lenses.pinCommitDetails(true);
    await moveTo(editor, 1);
    await vi.advanceTimersByTimeAsync(300);
    expect(listed()).toBe(HEAD);
    lenses.pinCommitDetails(false);
    await vi.advanceTimersByTimeAsync(0);
    expect(listed()).toBe(OLD);
    page.hide();
    await moveTo(editor, 0);
    expect(listed()).toBe(OLD);
    page.unhide();
    await vi.advanceTimersByTimeAsync(0);
    expect(listed()).toBe(HEAD);
    lenses.dispose();
  });

  it('have the lines of the files counted only while `Changed Files` is unfolded', async () => {
    const page = fakeWebviewView();
    const { fake, editor, lenses, list } = await setup();
    fake.calls[0]?.answer(THREE);
    page.open();
    await vi.advanceTimersByTimeAsync(300);
    expect(list.lines).toEqual([false]);
    list.isUnfolded = true;
    await moveTo(editor, 1);
    await vi.advanceTimersByTimeAsync(300);
    // `Commit Details` and the list share the one that has them.
    expect(list.lines).toEqual([false, true]);
    lenses.dispose();
  });

  it('do not wait for a blame behind another tab', async () => {
    const page = fakeWebviewView();
    const { lenses } = await setup();
    page.open();
    await vi.advanceTimersByTimeAsync(300);
    const shown = () => lenses.snapshot().sideBar.commitDetails.kind;
    expect(shown()).toBe('waiting');
    const { activeTabGroup } = vscode.window.tabGroups;
    Object.assign(activeTabGroup, { activeTab: {} });
    showEditors([]);
    fire('activeEditor', undefined);
    await vi.advanceTimersByTimeAsync(300);
    expect(shown()).toBe('empty');
    Object.assign(activeTabGroup, { activeTab: undefined });
    lenses.dispose();
  });

  it('have `Commit Details` read its commit again after a change of the repository', async () => {
    const page = fakeWebviewView();
    const { fake, lenses, reads } = await setup();
    fake.calls[0]?.answer(THREE);
    page.open();
    await vi.advanceTimersByTimeAsync(200);
    expect(reads).toEqual([HEAD]);
    fake.change({ refs: true });
    await vi.advanceTimersByTimeAsync(200);
    expect(reads).toEqual([HEAD, HEAD]);
    expect(lenses.snapshot().sideBar.changedFiles).toMatchObject({
      listed: { total: 2 },
    });
    // The message of the commit is read anew as well, and stays; also when only a graph forgets.
    const body = () => {
      const { commitDetails } = lenses.snapshot().sideBar;
      return commitDetails.kind === 'commit' && commitDetails.body;
    };
    const lines = [{ parts: [{ text: 'Why' }], startsParagraph: false }];
    expect(body()).toEqual(lines);
    fake.change({ refs: true });
    lenses.commitPieces.forget(WORKTREE);
    await vi.advanceTimersByTimeAsync(200);
    expect(body()).toEqual(lines);
    lenses.dispose();
  });

  it('are drawn again when a setting changes what they show', async () => {
    const page = fakeWebviewView();
    const { fake, lenses, setting } = await setup();
    fake.calls[0]?.answer(THREE);
    page.open();
    await vi.advanceTimersByTimeAsync(300);
    const picture = () => 'picture' in lenses.snapshot().sideBar.commitDetails;
    expect(picture()).toBe(true);
    setting.showAuthorPicture = false;
    lenses.redraw();
    await vi.advanceTimersByTimeAsync(100);
    expect(picture()).toBe(false);
    lenses.dispose();
  });

  it('open and copy the pull request, and say when there is none', async () => {
    const { fake, pulls, lenses } = await setup();
    const opened = vi.spyOn(vscode.env, 'openExternal');
    const copied = vi.spyOn(vscode.env.clipboard, 'writeText');
    const told = vi.spyOn(vscode.window, 'showInformationMessage');
    fake.calls[0]?.answer(THREE);
    await vi.advanceTimersByTimeAsync(0);
    await lenses.openPullRequest();
    await lenses.copyPullRequestLink();
    expect(told.mock.calls).toEqual(
      Array(2).fill(['No pull request link is known for this line.']),
    );
    expect([opened.mock.calls, copied.mock.calls]).toEqual([[], []]);
    pulls.traces.set(HEAD, GRADE_TRACES.confirmed);
    await lenses.openPullRequest();
    await lenses.copyPullRequestLink();
    expect(String(opened.mock.calls[0]?.[0])).toBe(GRADE_TRACES.confirmed.url);
    expect(copied.mock.calls).toEqual([[GRADE_TRACES.confirmed.url]]);
    // The tracer knows whether that one is to be asked about again.
    expect(pulls.calls.filter(([name]) => name === 'reopened')).toEqual([
      ['reopened', HEAD],
    ]);
    lenses.dispose();
  });

  it('open no commit for a link of another form or an unknown document', () => {
    const uri = 'file:///repo/a.txt';
    const file = { worktree: WORKTREE, path: new Uint8Array() };
    const records = new Map<string, DocumentRecord>([
      [uri, { generation: 1, shownAt: 0, file }],
    ]);
    const read = (args: unknown) => resolveCommitLink(records, args);
    expect(read({ uri, commit: OLD })).toEqual({ file, commit: OLD });
    for (const args of [
      undefined,
      null,
      'x',
      { uri },
      { uri, commit: 7 },
      { uri, commit: 'HEAD' },
      { uri, commit: OLD.slice(1) },
      { uri, commit: `${OLD}\n` },
      { uri: 'file:///repo/b.txt', commit: OLD },
    ]) {
      expect(read(args)).toBeUndefined();
    }
  });
});
