// filid:contract AC-extension-function-history
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import type { BlameAnswer } from '@plumbline/core/tools/blame-engine';
import { createLenses } from '#vscode/extension/lib/lenses/createLenses';
import { fakeWebviewView } from '#vscode/features/commit-details/__tests__/helpers/fakeWebviewView';
import {
  answerOf,
  fakeDependencies,
} from '#vscode/__tests__/helpers/fakeDependencies';
import { FakeEditor } from '#vscode/__tests__/helpers/fakeEditor';
import { FakeDocument } from '#vscode/__tests__/helpers/fakeDocument';
import {
  fire,
  resetHost,
  showEditors,
} from '#vscode/__tests__/helpers/fakeVscode';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const HEAD = 'a'.repeat(40);
const URI = 'file:///repo/a.txt';
/** Lines 3 to 5 of ten. */
const LINK = { uri: URI, line: 2, lastLine: 4, name: 'leanOf' };
const TEXT = 'x\n'.repeat(10);
const ANSWER: BlameAnswer = answerOf(HEAD, 10);
const VIEW = 'plumbline.lineHistory';
const entryOf = (summary: string) => ({
  ...{ commit: HEAD, summary, authorName: 'Ann', path: 'a.txt' },
  ...{ authorEmail: 'ann@example.invalid', authorTime: 1_800_000_000 },
});

describe('the history of a function', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    resetHost();
  });

  /** Lenses over a file of ten lines whose blame is there, with the cursor on the first one. */
  const setup = async () => {
    type Head = Pick<
      vscode.TreeView<unknown>,
      'visible' | 'message' | 'description'
    >;
    const heads = new Map<string, Head>();
    vi.spyOn(vscode.window, 'createTreeView').mockImplementation((id) => {
      const view = {
        visible: true,
        onDidChangeVisibility: () => ({ dispose: () => undefined }),
        dispose: () => undefined,
      };
      heads.set(id, view);
      return view as unknown as vscode.TreeView<unknown>;
    });
    const run = vi.spyOn(vscode.commands, 'executeCommand');
    const { calls, deps, state } = fakeDependencies(HEAD);
    /** The lines that were asked for, first of the text and then of `HEAD`. */
    const asked: unknown[] = [];
    /** Whether each history that was asked for was given up. */
    const signals: Array<AbortSignal | undefined> = [];
    const git = { found: 'some' as 'some' | 'none' | 'fails', isCut: false };
    let end = () => undefined as void;
    const document = new FakeDocument('/repo/a.txt', TEXT);
    const editor = new FakeEditor(document);
    showEditors([editor]);
    const lenses = createLenses({
      ...deps,
      history: {
        ...deps.history,
        list: async () => ({
          ok: true,
          value: { entries: [], truncated: false },
        }),
        readCommittedLines: async (_wt, { contents, line, lastLine }) => {
          asked.push(['now', line, lastLine, contents.length]);
          const path = Buffer.from('old.txt');
          const value = { path, line: line + 10, lastLine: lastLine + 10 };
          return git.found === 'fails'
            ? { ok: false, error: { kind: 'not-blameable' } }
            : { ok: true, value: git.found === 'none' ? undefined : value };
        },
        readLines: async (_wt, { lastLine, line, path }, _limit, options) => {
          if (lastLine === undefined) {
            const entries = [entryOf(`line ${line}`)];
            return { ok: true, value: { entries, truncated: false } };
          }
          asked.push([Buffer.from(path).toString(), line, lastLine]);
          signals.push(options.signal);
          const entries = [entryOf('newest')];
          options.onEntries?.(entries);
          await new Promise<void>((resolve) => {
            end = () => resolve();
          });
          return git.isCut
            ? { ok: false, error: { kind: 'cancelled' } }
            : {
                ok: true,
                value: {
                  entries: [...entries, entryOf('first')],
                  truncated: false,
                },
              };
        },
      },
    });
    const wait = (ms = 600) => vi.advanceTimersByTimeAsync(ms);
    await wait(0);
    calls.forEach((call) => call.answer(ANSWER));
    await wait();
    return {
      ...{ asked, calls, document, editor, git, lenses },
      ...{ run, signals, state, wait },
      head: () => heads.get(VIEW),
      rows: () => lenses.snapshot().sideBar.lineHistory.map(({ text }) => text),
      /** Lets git come to its end. */
      finish: async () => {
        await wait(0);
        end();
        await wait(0);
      },
      moveTo: async (line: number) => {
        editor.selection = new vscode.Selection(line, 0, line, 0);
        fire('selection', { textEditor: editor });
        await wait();
      },
    };
  };

  it('is shown as it is found, under its name, and leaves the focus where it is', async () => {
    const { asked, finish, head, lenses, rows, run, wait } = await setup();
    expect(rows()).toEqual(['line 1']);
    await lenses.showFunctionHistory(LINK);
    await wait(0);
    expect(run).toHaveBeenCalledWith(`${VIEW}.focus`, { preserveFocus: true });
    expect(asked).toEqual([
      ['now', 3, 5, TEXT.length],
      ['old.txt', 13, 15],
    ]);
    expect([rows(), head()?.description]).toEqual([['newest'], 'leanOf']);
    await finish();
    expect(rows()).toEqual(['newest', 'first']);
    lenses.dispose();
  });

  it('stays until the cursor goes to a line outside of it', async () => {
    const { asked, finish, head, lenses, moveTo, rows, wait } = await setup();
    await lenses.showFunctionHistory(LINK);
    await finish();
    // The cursor stands outside already, which is no reason to end what was just asked for.
    await wait(5000);
    for (const line of [4, 2, 3]) {
      await moveTo(line);
      expect(rows()).toEqual(['newest', 'first']);
    }
    expect(asked).toHaveLength(2);
    await moveTo(5);
    expect([rows(), head()?.description]).toEqual([['line 6'], undefined]);
    await moveTo(3);
    expect(rows()).toEqual(['line 4']);
    lenses.dispose();
  });

  it('stays wherever the cursor goes while it is pinned', async () => {
    const page = fakeWebviewView();
    const { finish, lenses, moveTo, rows, wait } = await setup();
    page.open();
    await wait();
    lenses.pinCommitDetails(true);
    await lenses.showFunctionHistory(LINK);
    await finish();
    await moveTo(8);
    expect(rows()).toEqual(['newest', 'first']);
    lenses.pinCommitDetails(false);
    await wait();
    expect(rows()).toEqual(['line 9']);
    lenses.dispose();
  });

  it.each([
    ['ends', false],
    ['stays, while it is pinned,', true],
  ])('%s once every tab is closed', async (_, isPinned) => {
    const page = fakeWebviewView();
    const { editor, finish, lenses, rows, wait } = await setup();
    const { activeTabGroup } = vscode.window.tabGroups;
    Object.assign(activeTabGroup, { activeTab: {} });
    page.open();
    await wait();
    lenses.pinCommitDetails(isPinned);
    await lenses.showFunctionHistory(LINK);
    await finish();
    showEditors([]);
    fire('activeEditor', undefined);
    await wait();
    // Another tab is looked at, and then the file once more.
    expect(rows()).toEqual(['newest', 'first']);
    showEditors([editor]);
    fire('activeEditor', editor);
    await wait();
    expect(rows()).toEqual(['newest', 'first']);
    showEditors([]);
    Object.assign(activeTabGroup, { activeTab: undefined });
    fire('activeEditor', undefined);
    await wait();
    expect(rows()).toEqual(isPinned ? ['newest', 'first'] : []);
    lenses.dispose();
  });

  it('says that nothing of it is committed, and never so when git failed', async () => {
    const { finish, git, head, lenses, rows, wait } = await setup();
    git.found = 'none';
    await lenses.showFunctionHistory(LINK);
    await wait(0);
    expect(rows()).toEqual([]);
    expect(head()?.message).toBe('This function is not committed yet.');
    const unread = 'git could not read the history of this function.';
    git.found = 'fails';
    await lenses.showFunctionHistory(LINK);
    await wait(0);
    expect([rows(), head()?.message]).toEqual([[unread], undefined]);
    [git.found, git.isCut] = ['some', true];
    await lenses.showFunctionHistory(LINK);
    await wait(0);
    await finish();
    expect(rows()).toEqual(['newest', unread]);
    lenses.dispose();
  });

  it('follows its lines through edits, and is read again after a commit', async () => {
    const all = await setup();
    const { asked, calls, document, finish, lenses, moveTo, state, wait } = all;
    await moveTo(3);
    await lenses.showFunctionHistory(LINK);
    await finish();
    const longer = `y\ny\n${TEXT}`;
    await document.type('y\ny\n', [0, 0]);
    await moveTo(6);
    expect(all.rows()).toEqual(['newest', 'first']);
    asked.length = 0;
    state.head = 'b'.repeat(40);
    await document.save();
    await wait(0);
    calls.at(-1)?.answer(answerOf(state.head, 12));
    await wait();
    expect(asked[0]).toEqual(['now', 5, 7, longer.length]);
    await finish();
    await moveTo(7);
    expect(all.rows()).toEqual(['line 8']);
    lenses.dispose();
  });

  it('ends with the function, and does not take what stands there then for it', async () => {
    for (const [from, to, text] of [
      [[2, 0], [5, 0], ''],
      [[1, 0], [8, 0], ''],
      [[0, 0], [9, 0], 'z\n'.repeat(7)],
    ] as const) {
      const all = await setup();
      const { document, finish, head, lenses, moveTo, rows, wait } = all;
      await moveTo(2);
      await lenses.showFunctionHistory(LINK);
      await finish();
      expect(head()?.description).toBe('leanOf');
      await document.type(text, from, to);
      await wait();
      await moveTo(2);
      expect(rows()).not.toContain('newest');
      expect(head()?.description).toBeUndefined();
      lenses.dispose();
      resetHost();
    }
  });

  it('stays when an edit above pushes the cursor, or changes its first line too', async () => {
    const { document, finish, head, lenses, moveTo, rows } = await setup();
    await moveTo(8);
    await lenses.showFunctionHistory(LINK);
    await finish();
    await document.type('y\ny\n', [0, 0], [0, 0]);
    await moveTo(8);
    await moveTo(10);
    expect(rows()).toEqual(['newest', 'first']);
    // Its first line is line 4 now.
    await document.type('y\ny', [3, 1], [4, 1]);
    await moveTo(4);
    expect(rows()).toEqual(['newest', 'first']);
    await moveTo(3);
    expect(head()?.description).toBeUndefined();
    lenses.dispose();
  });

  it('does not take in what is written right behind it', async () => {
    const { document, finish, head, lenses, moveTo } = await setup();
    await moveTo(4);
    await lenses.showFunctionHistory(LINK);
    await finish();
    await document.type('\n\n', [4, 1], [4, 1]);
    await moveTo(4);
    expect(head()?.description).toBe('leanOf');
    await moveTo(6);
    expect(head()?.description).toBeUndefined();
    lenses.dispose();
  });

  it('is given up in git once another is asked for', async () => {
    const { finish, lenses, signals, wait } = await setup();
    await lenses.showFunctionHistory(LINK);
    await wait(0);
    await lenses.showFunctionHistory({ ...LINK, line: 6, lastLine: 7 });
    await wait(0);
    expect(signals.map((one) => one?.aborted)).toEqual([true, false]);
    await finish();
    lenses.dispose();
  });

  it('has room for a part of a long name', async () => {
    const { finish, head, lenses } = await setup();
    await lenses.showFunctionHistory({ ...LINK, name: 'x'.repeat(5000) });
    await finish();
    expect(head()?.description).toBe(`${'x'.repeat(59)}…`);
    lenses.dispose();
  });

  it('is not shown for a wrong argument', async () => {
    const { asked, lenses, rows, wait } = await setup();
    for (const args of [
      ...[undefined, null, URI, { ...LINK, uri: 7 }, { ...LINK, name: 7 }],
      ...[{ ...LINK, line: 1.5 }, { ...LINK, lastLine: '4' }, { uri: URI }],
    ]) {
      await lenses.showFunctionHistory(args);
    }
    await wait();
    expect([asked, rows()]).toEqual([[], ['line 1']]);
    lenses.dispose();
  });
});
