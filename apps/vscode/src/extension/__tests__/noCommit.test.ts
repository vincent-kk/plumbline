// filid:contract AC-extension-no-commit
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import type { BlameGroup } from '@plumbline/core/tools/blame-engine';
import { resetHost, showEditors } from '#vscode/__tests__/helpers/fakeVscode';
import { fakeWebviewView } from '#vscode/features/commit-details/__tests__/helpers/fakeWebviewView';
import { createLenses } from '../lib/lenses/createLenses';
import { PRESENTATION } from '#vscode/features/blame/constants/presentation';
import { blameState } from '#vscode/features/blame/lib/rules/blameState';
import type { DocumentRecord } from '#vscode/features/blame/types/documentRecord';
import type { LensDependencies } from '../types/lensDependencies';
import {
  fakeDependencies,
  WORKTREE,
} from '#vscode/__tests__/helpers/fakeDependencies';
import { FakeEditor } from '#vscode/__tests__/helpers/fakeEditor';
import { FakeDocument } from '#vscode/__tests__/helpers/fakeDocument';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const M = 'a'.repeat(40);
const FILE = { worktree: WORKTREE, path: Uint8Array.of(97) };
const { failed, fetching } = PRESENTATION.status;
const ARRIVED = {
  requestedAt: 0,
  arrived: [{ commit: M, origLine: 1, finalLine: 1, count: 1 }],
  arrivedLineCount: 2,
};
const HISTORY = 'git has no history of this file';
const PLACE = 'Open a file of a git repository first';
const UNCOMMITTED = 'This line is not committed yet.';
const UNCOUNTED = 'The file ends before this line, so it has no commit.';
const OUTSIDE = 'This file is in no git repository';
const ASKED = 'Put the cursor on a line of a file in a git repository.';
type Locate = LensDependencies['locator']['locate'];
const nowhere: Locate = async () => ({ ok: true, value: undefined });
/** What stands at the cursor, and what the commands and `Commit Details` say of it. */
interface Case {
  readonly shows?: false;
  readonly line?: number;
  readonly group?: Partial<BlameGroup>;
  readonly error?: {
    readonly kind: 'no-key' | 'not-blameable' | 'truncated';
  };
  readonly isRunning?: true;
  readonly locate?: Locate;
  /** git neither tracks nor ignores the file. */
  readonly isNew?: true;
  /** The repository has no commit yet. */
  readonly isUnborn?: true;
  readonly said: string;
  /** What `File History` and whole-file blame say, when they can do what the others cannot. */
  readonly file?: string | false;
  readonly commitDetails?: string;
}

describe('a command that cannot act at the cursor', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    resetHost();
  });

  it.each<[string, Case]>([
    ['no file is shown', { shows: false, said: PLACE, commitDetails: ASKED }],
    [
      'its file is in no repository',
      { locate: nowhere, said: OUTSIDE, commitDetails: ASKED },
    ],
    [
      'its file is not tracked',
      {
        error: { kind: 'not-blameable' },
        said: HISTORY,
        commitDetails: HISTORY,
      },
    ],
    [
      'its repository has no commit',
      { isUnborn: true, said: HISTORY, commitDetails: HISTORY },
    ],
    [
      'its file is still to be committed',
      {
        ...{ error: { kind: 'no-key' }, isNew: true },
        ...{ said: UNCOMMITTED, file: HISTORY },
        commitDetails: 'Not committed yet',
      },
    ],
    [
      'the first commit of its repository is still to come',
      {
        ...{ isUnborn: true, isNew: true },
        ...{ said: UNCOMMITTED, file: HISTORY },
        commitDetails: 'Not committed yet',
      },
    ],
    [
      'it is after the last line feed of a file that is still to be committed',
      {
        ...{ error: { kind: 'not-blameable' }, isNew: true, line: 2 },
        ...{ said: UNCOUNTED, file: HISTORY },
        commitDetails: UNCOUNTED,
      },
    ],
    [
      'git failed',
      {
        ...{ error: { kind: 'truncated' }, commitDetails: 'Blame failed' },
        said: 'Not possible now: Blame failed',
      },
    ],
    [
      'its blame still runs',
      { isRunning: true, said: 'Not possible now: Loading blame', file: false },
    ],
    [
      'it is after the last line feed',
      {
        ...{ line: 2, file: false },
        said: 'The file ends before this line, so it has no commit.',
        commitDetails: 'The file ends before this line, so it has no commit.',
      },
    ],
    [
      'its line is not committed',
      {
        ...{ group: { commit: '0'.repeat(40) }, file: false },
        said: 'This line is not committed yet.',
        commitDetails: 'Not committed yet',
      },
    ],
  ])('says why when %s', async (_, given) => {
    const {
      error,
      file = given.said,
      group,
      commitDetails,
      line = 0,
      said,
    } = given;
    const page = fakeWebviewView();
    vi.spyOn(vscode.window, 'createTreeView').mockReturnValue({
      onDidChangeVisibility: () => ({ dispose: () => undefined }),
      dispose: () => undefined,
    } as unknown as vscode.TreeView<unknown>);
    const { calls, deps } = fakeDependencies(M);
    const list = vi.fn(async () => ({
      ok: true as const,
      value: { entries: [], truncated: false },
    }));
    const document = new FakeDocument('/repo/a.txt', 'one\ntwo\n');
    showEditors(given.shows === false ? [] : [new FakeEditor(document, line)]);
    const lenses = createLenses({
      ...deps,
      isToBeCommitted: async () => given.isNew === true,
      ...(given.isUnborn && {
        readHead: async () => ({ ok: true, value: undefined }),
      }),
      history: { ...deps.history, list },
      locator: {
        ...deps.locator,
        ...(given.locate && { locate: given.locate }),
      },
      engine: {
        ...deps.engine,
        ...(error && { blameFile: async () => ({ ok: false, error }) }),
      },
    });
    await vi.advanceTimersByTimeAsync(0);
    if (given.isRunning !== true) {
      const all = { commit: M, origLine: 1, finalLine: 1, count: 2, ...group };
      const blame = { lineCount: 2, groups: [all] };
      calls[0]?.answer({ blame, source: 'git' });
    }
    page.open();
    await vi.advanceTimersByTimeAsync(400);
    const tell = vi.spyOn(vscode.window, 'showInformationMessage');
    const toldBy = async (run: () => unknown) => {
      tell.mockClear();
      await run();
      return tell.mock.calls.map(([text]) => String(text));
    };
    for (const run of [
      () => lenses.openCommit(),
      () => lenses.openCommitPatch(),
      () => lenses.copyCommitId(),
      () => lenses.openCommitOnGithub(),
      () => lenses.openFileAtCommit(),
      () => lenses.openPreviousChange(),
      () => lenses.lookUpPullRequest(undefined),
    ]) {
      expect(await toldBy(run)).toEqual([said]);
    }
    const toggled = await toldBy(() => lenses.toggleFileBlame());
    expect(toggled).toEqual(file === false ? [] : [file]);
    // The history of a file is another question than that of a line.
    const listed = await toldBy(() => lenses.showFileHistory());
    expect(listed).toEqual([file === false || error ? HISTORY : file]);
    if (given.isUnborn) {
      expect(list).not.toHaveBeenCalled();
    }
    if (commitDetails !== undefined) {
      const shown = lenses.snapshot().sideBar.commitDetails;
      expect(shown).toMatchObject(
        commitDetails === ASKED
          ? { kind: 'empty' }
          : { kind: 'note', text: commitDetails },
      );
    }
    lenses.dispose();
  });

  it('says what it could not read', async () => {
    const { calls, change, deps } = fakeDependencies(M);
    showEditors([new FakeEditor(new FakeDocument('/repo/a.txt', 'one\n'))]);
    let isBroken = false;
    const { blameFile } = deps.engine;
    const lenses = createLenses({
      ...deps,
      engine: {
        ...deps.engine,
        blameFile: async (...asked) =>
          isBroken
            ? { ok: false, error: { kind: 'truncated' } }
            : blameFile(...asked),
      },
      history: {
        ...deps.history,
        list: async () => ({
          ok: false,
          error: { kind: 'killed', signal: 'SIGKILL' },
        }),
      },
    });
    await vi.advanceTimersByTimeAsync(0);
    const group = { commit: M, origLine: 1, finalLine: 1, count: 1 };
    const groups = [{ ...group, boundary: true as const }];
    calls[0]?.answer({ blame: { lineCount: 1, groups }, source: 'git' });
    await vi.advanceTimersByTimeAsync(0);
    const tell = vi.spyOn(vscode.window, 'showInformationMessage');
    await lenses.showFileHistory();
    expect(tell.mock.calls).toEqual([
      ['git could not read the history of this file.'],
    ]);
    // Whole-file blame that is on goes off, also once its blame is gone.
    lenses.toggleFileBlame();
    isBroken = true;
    change({ shallow: true });
    await vi.advanceTimersByTimeAsync(0);
    lenses.toggleFileBlame();
    expect(tell).toHaveBeenCalledTimes(1);
    lenses.toggleFileBlame();
    expect(tell).toHaveBeenLastCalledWith('Not possible now: Blame failed');
    lenses.dispose();
  });

  /** An open file of three lines in sight, with every view of the side bar beside it. */
  const watched = async (
    encoding?: string,
    more: Partial<LensDependencies> = {},
  ) => {
    const page = fakeWebviewView();
    const trees = new Map<string, { message?: string }>();
    vi.spyOn(vscode.window, 'createTreeView').mockImplementation((id) => {
      const tree = {
        message: undefined,
        visible: true,
        onDidChangeVisibility: () => ({ dispose: () => undefined }),
        dispose: () => undefined,
      };
      trees.set(id, tree);
      return tree as unknown as vscode.TreeView<never>;
    });
    /** The views whose progress bar moves. */
    const waiting = new Set<string>();
    vi.spyOn(vscode.window, 'withProgress').mockImplementation(
      async ({ location }, run) => {
        const id = (location as { viewId: string }).viewId;
        waiting.add(id);
        const ended = await run(
          { report: () => undefined },
          {
            isCancellationRequested: false,
            onCancellationRequested: () => ({ dispose: () => undefined }),
          },
        );
        waiting.delete(id);
        return ended;
      },
    );
    const fake = fakeDependencies(M);
    const none = { entries: [], truncated: false };
    const list = async () => ({ ok: true, value: none }) as const;
    const history = { ...fake.deps.history, list, readLines: list };
    const document = new FakeDocument('/repo/a.txt', 'a\nb\nc\n', encoding);
    showEditors([new FakeEditor(document)]);
    const lenses = createLenses({ ...fake.deps, history, ...more });
    page.open();
    const rest = () => vi.advanceTimersByTimeAsync(400);
    await rest();
    const tell = vi.spyOn(vscode.window, 'showInformationMessage');
    return {
      ...{ ...fake, document, lenses, rest, waiting },
      commitDetails: () => lenses.snapshot().sideBar.commitDetails,
      messageOf: (id: string) => trees.get(id)?.message,
      said: async () => {
        tell.mockClear();
        await lenses.copyCommitId();
        return tell.mock.calls.map(([text]) => text);
      },
    };
  };
  const whole = { commit: M, origLine: 1, finalLine: 1, count: 3 };
  const table = { lineCount: 3, groups: [whole] };
  const UNSAVED = 'Save this file to see its blame';

  it('waits for the blame of a text that was replaced, and never says that there is no history', async () => {
    const { calls, document, commitDetails, lenses, rest, said } =
      await watched();
    calls[0]?.answer({ blame: table, source: 'git' });
    await rest();
    await document.type('x\ny\nz\n', [0, 0], [3, 0]);
    await rest();
    expect(await said()).toEqual(['Not possible now: Loading blame']);
    expect(commitDetails()).toEqual({ kind: 'waiting' });
    calls.at(-1)?.fail({ kind: 'truncated' });
    await rest();
    expect(await said()).toEqual([UNSAVED]);
    expect(commitDetails()).toMatchObject({ kind: 'note', text: UNSAVED });
    lenses.dispose();
  });

  it('asks for a save where only the saved text can be blamed', async () => {
    const { calls, document, commitDetails, lenses, rest, said } =
      await watched('utf16le');
    calls[0]?.answer({ blame: table, source: 'git' });
    await rest();
    await document.type('x\ny\nz\n', [0, 0], [3, 0]);
    await rest();
    expect(await said()).toEqual([UNSAVED]);
    expect(commitDetails()).toMatchObject({ kind: 'note', text: UNSAVED });
    lenses.dispose();
  });

  it('asks for no save of a file that git does not know', async () => {
    const { calls, document, lenses, rest, said } = await watched();
    calls[0]?.fail({ kind: 'not-blameable' });
    await rest();
    await document.type('x\ny\nz\n', [0, 0], [3, 0]);
    await vi.advanceTimersByTimeAsync(2000);
    calls.at(-1)?.fail({ kind: 'not-blameable' });
    await rest();
    expect(await said()).toEqual([HISTORY]);
    lenses.dispose();
  });

  it('ends the wait of File History in a repository without a commit', async () => {
    const { lenses, messageOf, waiting } = await watched(undefined, {
      readHead: async () => ({ ok: true, value: undefined }),
    });
    expect(messageOf('plumbline.fileHistory')).toBe(HISTORY);
    expect([...waiting]).toEqual([]);
    lenses.dispose();
  });

  it('shows a commit that arrived while a failed blame is tried again', async () => {
    const { calls, change, commitDetails, lenses, rest } = await watched();
    calls[0]?.fail({ kind: 'truncated' });
    await rest();
    expect(commitDetails()).toMatchObject({ text: 'Blame failed' });
    change({ shallow: true });
    await rest();
    calls.at(-1)?.progress?.([whole], 3);
    await rest();
    expect(commitDetails().kind).toBe('commit');
    lenses.dispose();
  });

  it('says without words that it fetches', async () => {
    const { calls, commitDetails, lenses, rest } = await watched();
    calls[0]?.fail({ kind: 'deferred-partial-clone' });
    await rest();
    void lenses.fetchActive();
    await rest();
    expect(commitDetails()).toEqual({ kind: 'waiting' });
    lenses.dispose();
  });
});

it('decides in one order how it stands with a blame', () => {
  const at: [string, Partial<DocumentRecord> | undefined, boolean?][] = [
    ['unknown', undefined],
    ['unknown', {}],
    ['outside', { isSettled: true }],
    ['without', { isSettled: true, file: FILE }],
    ['without', { isSettled: true, file: FILE }, true],
    ['new', { isSettled: true, file: FILE, isNew: true, requestedAt: 0 }],
    ['new', { isSettled: true, file: FILE, isNew: true }, true],
    ['table', { file: FILE, isNew: true, ...ARRIVED }],
    ['unsaved', { isSettled: true, file: FILE, unsavedText: 'unread' }, true],
    ['waiting', { isSettled: true, file: FILE, unsavedText: 'awaited' }, true],
    ['waiting', { requestedAt: 0 }],
    ['status', { file: FILE, status: failed, requestedAt: 0 }],
    ['waiting', { file: FILE, status: fetching }],
    ['table', { file: FILE, status: failed, ...ARRIVED }],
    ['status', { file: FILE, status: failed, ...ARRIVED }, true],
  ];
  for (const [kind, known, isDirty = false] of at) {
    const record = known && { generation: 1, shownAt: 0, ...known };
    expect([known, blameState(record, isDirty).kind]).toEqual([known, kind]);
  }
});
