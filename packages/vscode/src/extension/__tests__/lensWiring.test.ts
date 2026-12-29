// filid:contract AC-extension-lenses
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import {
  fakeDependencies,
  WORKTREE,
} from '#vscode/__tests__/helpers/fakeDependencies';
import { FakeEditor } from '#vscode/__tests__/helpers/fakeEditor';
import { fakePullRequests } from '#vscode/tools/pull-words/__tests__/helpers/fakePullRequests';
import { fakeWebviewView } from '#vscode/features/commit-details/__tests__/helpers/fakeWebviewView';
import type { LensDependencies } from '../types/lensDependencies';
import { FakeDocument } from '#vscode/__tests__/helpers/fakeDocument';
import { resetHost, showEditors } from '#vscode/__tests__/helpers/fakeVscode';
import { createLenses } from '../lib/lenses/createLenses';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const HEAD = 'a'.repeat(40);
const OTHER = 'b'.repeat(40);
const URI = 'file:///repo/a.txt';
const NOTHING = { entries: [], truncated: false };

describe('the lenses as the extension joins them', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    resetHost();
  });

  /** Lenses over a blamed document of three lines, which are one function. */
  const setup = async (more: Partial<LensDependencies> = {}) => {
    const hovers = vi.spyOn(vscode.languages, 'registerHoverProvider');
    const register = vi.spyOn(vscode.languages, 'registerCodeLensProvider');
    const range = new vscode.Range(0, 0, 2, 0);
    vi.spyOn(vscode.commands, 'executeCommand').mockResolvedValue([
      { kind: 11, name: 'f', children: [], range },
    ]);
    const views = vi.spyOn(vscode.window, 'createTreeView').mockReturnValue({
      visible: true,
      onDidChangeVisibility: () => ({ dispose: () => undefined }),
      dispose: () => undefined,
    } as unknown as vscode.TreeView<unknown>);
    const fake = fakeDependencies(HEAD);
    const pulls = fakePullRequests();
    const asked: string[] = [];
    const document = new FakeDocument('/repo/a.txt', '1\n2\n3\n');
    const editor = new FakeEditor(document);
    showEditors([editor]);
    const signals: (AbortSignal | undefined)[] = [];
    const { history } = fake.deps;
    const lenses = createLenses({
      ...fake.deps,
      pullRequests: pulls.pullRequests,
      codeLensSettings: () => ({
        ...{ enabled: true, form: 'recentChangeAndAuthors' },
      }),
      commits: {
        read: async (_wt, ids) => ({
          ok: true,
          value: new Map(
            ids.map((id) => [
              id,
              {
                ...{ authorName: 'Ann', authorMail: 'ann@example.invalid' },
                // The latest change of the function is not that of the cursor's line.
                authorTime: id === OTHER ? 2 : 1,
                summary: 's',
              },
            ]),
          ),
        }),
      },
      history: {
        ...history,
        readBody: (...args) => {
          asked.push('message');
          signals.push(args[2]);
          return history.readBody(...args);
        },
        readCommittedLines: async (_wt, { line, lastLine }) => {
          asked.push(`lines ${line} to ${lastLine}`);
          return { ok: true, value: undefined };
        },
        list: async () => ({ ok: true, value: NOTHING }),
        readLines: async () => ({ ok: true, value: NOTHING }),
        readLineDiff: (...args) => {
          asked.push('change');
          return history.readLineDiff(...args);
        },
      },
      ...more,
    });
    await vi.advanceTimersByTimeAsync(0);
    fake.calls[0]?.answer({
      blame: {
        lineCount: 3,
        groups: [
          { commit: HEAD, origLine: 1, finalLine: 1, count: 1 },
          { commit: OTHER, origLine: 1, finalLine: 2, count: 2 },
        ],
      },
      source: 'git',
    });
    await vi.advanceTimersByTimeAsync(0);
    const provider = register.mock.calls[0]![1];
    const { provideHover } = hovers.mock.calls[0]![1];
    return {
      ...{ asked, document, editor, fake, lenses, provider, pulls, signals },
      views,
      /** Asks for the hover at the end of the cursor line. */
      hover: () => provideHover(document, new vscode.Position(0, 1), token),
      /** Has VS Code place the lenses and show every one of them. */
      resolved: async () => {
        const placed =
          (await provider.provideCodeLenses(document, token)) ?? [];
        for (const lens of placed) {
          await provider.resolveCodeLens?.(lens, token);
        }
        return placed;
      },
    };
  };
  const token = {
    isCancellationRequested: false,
    onCancellationRequested: () => ({ dispose: () => undefined }),
  };

  it('show the history of the function that the lens of its authors names', async () => {
    const { asked, lenses, resolved } = await setup();
    const placed = await resolved();
    const authors = placed.find(
      ({ command }) => command?.command === 'authors',
    );
    await vi.advanceTimersByTimeAsync(600);
    asked.length = 0;
    // No compiler sees what a command hands over.
    await lenses.showFunctionHistory(authors?.command?.arguments?.[0]);
    await vi.advanceTimersByTimeAsync(0);
    expect(asked).toEqual(['lines 1 to 3']);
    lenses.dispose();
  });

  it('read a commit once for all who show it, and again after the repository changed', async () => {
    const { asked, fake, lenses } = await setup();
    const pieces = lenses.commitPieces.open(WORKTREE, HEAD, () => undefined);
    await vi.advanceTimersByTimeAsync(600);
    // The card of the status bar and Commit Details share one reading; a piece in another page has its own.
    expect(asked.filter((one) => one === 'message')).toHaveLength(2);
    asked.length = 0;
    fake.change({ refs: true });
    await vi.advanceTimersByTimeAsync(600);
    expect(asked.filter((one) => one === 'message')).toHaveLength(2);
    pieces.dispose();
    lenses.dispose();
  });

  it('ask VS Code for the code lenses once when all is drawn again', async () => {
    const { lenses, provider } = await setup();
    const heard = vi.fn();
    provider.onDidChangeCodeLenses?.(heard);
    lenses.redraw();
    expect(heard).toHaveBeenCalledOnce();
    lenses.dispose();
  });

  it('start a reading that goes on for Commit Details when the repository changed', async () => {
    const page = fakeWebviewView();
    const { fake, lenses, signals } = await setup();
    page.open();
    await vi.advanceTimersByTimeAsync(600);
    signals.length = 0;
    fake.change({ refs: true });
    // Later ones can be of the card of the status bar.
    expect(signals.map((signal) => signal?.aborted)).toEqual([false]);
    await vi.advanceTimersByTimeAsync(600);
    expect(signals[0]?.aborted).toBe(false);
    lenses.dispose();
  });

  it('look up the commit of a code lens that comes when nothing else happens', async () => {
    const { lenses, pulls, resolved } = await setup();
    await vi.advanceTimersByTimeAsync(5000);
    pulls.calls.length = 0;
    await resolved();
    await vi.advanceTimersByTimeAsync(300);
    expect(pulls.calls).toEqual([['watch', URI, OTHER, HEAD]]);
    lenses.dispose();
  });

  it('ask again whose repositories the remotes name, for Commit Details and for a piece in another page', async () => {
    const page = fakeWebviewView();
    const readRepositoryUrls = vi.fn(async () => []);
    const { lenses, pulls } = await setup({ readRepositoryUrls });
    pulls.traces.set(HEAD, {
      ...{ isStored: true, grade: 'confirmed', number: 7 },
      repositoryUrl: 'https://github.com/o/r',
      pulls: [
        {
          number: 7,
          url: 'https://github.com/x/y/pull/7',
        },
      ],
    });
    page.open();
    lenses.commitPieces.open(WORKTREE, HEAD, () => undefined);
    await vi.advanceTimersByTimeAsync(600);
    expect(readRepositoryUrls).toHaveBeenCalledTimes(2);
    lenses.hostsChanged();
    await vi.advanceTimersByTimeAsync(600);
    expect(readRepositoryUrls).toHaveBeenCalledTimes(4);
    lenses.dispose();
  });

  it('mark the user behind the name in the lens of the authors', async () => {
    const { lenses, resolved } = await setup({
      readUser: async () => ({
        ok: true,
        value: { email: 'ann@example.invalid' },
      }),
    });
    const placed = await resolved();
    const authors = placed.find(
      ({ command }) => command?.command === 'authors',
    );
    expect(authors?.command?.title).toBe('Ann (You)');
    lenses.dispose();
  });

  it('leave the name alone in the rows of a history, which is a list', async () => {
    const { history } = fakeDependencies(HEAD).deps;
    const { lenses, views } = await setup({
      readUser: async () => ({
        ok: true,
        value: { email: 'ann@example.invalid' },
      }),
      // Until git has walked back, the commit that blame names is the one row.
      history: {
        ...history,
        list: async () => ({ ok: true, value: NOTHING }),
        readLines: () => new Promise(() => undefined),
      },
    });
    await vi.advanceTimersByTimeAsync(2000);
    const told = await Promise.all(
      views.mock.calls.map(async ([, { treeDataProvider: rows }]) => {
        const nodes = (await rows.getChildren()) ?? [];
        const items = await Promise.all(nodes.map(rows.getTreeItem));
        return items.map(({ tooltip }) => String(tooltip));
      }),
    );
    const names = told.flat().filter((one) => one.includes('Ann'));
    expect(names).toHaveLength(1);
    expect(names[0]).not.toContain('(You)');
    lenses.dispose();
  });

  it('read the change of a line again for the hover once the repository changed', async () => {
    const { asked, fake, hover, lenses } = await setup();
    const changes = () => asked.filter((one) => one === 'change').length;
    await vi.advanceTimersByTimeAsync(600);
    await hover();
    await hover();
    expect(changes()).toBe(1);
    fake.change({ refs: true });
    await hover();
    expect(changes()).toBe(2);
    lenses.dispose();
  });

  it('draw the end of the line once for an edit', async () => {
    const { document, editor, lenses } = await setup();
    await document.type('x', [2, 1]);
    await vi.advanceTimersByTimeAsync(0);
    editor.drawn.length = 0;
    await document.type('y', [2, 2]);
    await vi.advanceTimersByTimeAsync(0);
    expect(editor.drawn).toHaveLength(1);
    lenses.dispose();
  });

  it('tell the lookup of the commits of the code lenses with that of the cursor', async () => {
    const { lenses, pulls, resolved } = await setup();
    await resolved();
    pulls.calls.length = 0;
    await vi.advanceTimersByTimeAsync(600);
    const watched = pulls.calls.filter(
      ([call, name]) => call === 'watch' && name === URI,
    );
    // Once, with the commit of the cursor and that of the lens.
    expect(watched).toEqual([['watch', URI, OTHER, HEAD]]);
    lenses.dispose();
  });
});
