// filid:contract AC-code-lens-provider
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import type { CodeLensForm } from '../constants/codeLens';
import { createLenses } from '#vscode/extension/lib/lenses/createLenses';
import {
  answerOf,
  fakeDependencies,
} from '#vscode/__tests__/helpers/fakeDependencies';
import { FakeEditor } from '#vscode/__tests__/helpers/fakeEditor';
import { FakeDocument } from '#vscode/__tests__/helpers/fakeDocument';
import { fakePullRequests } from '#vscode/tools/pull-words/__tests__/helpers/fakePullRequests';
import { resetHost, showEditors } from '#vscode/__tests__/helpers/fakeVscode';
import { GRADE_TRACES } from '#vscode/tools/pull-words/__tests__/helpers/pullTraces';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const HEAD = 'a'.repeat(40);
const LATE = 'b'.repeat(40);
const URI = 'file:///repo/a.txt';
/** Lines 1 and 2 of `HEAD`, line 3 of the later `LATE`. */
const THREE = {
  ...answerOf(HEAD, 3),
  blame: {
    lineCount: 3,
    groups: [
      { commit: HEAD, origLine: 1, finalLine: 1, count: 2 },
      { commit: LATE, origLine: 3, finalLine: 3, count: 1 },
    ],
  },
};
const token = {
  isCancellationRequested: false,
  onCancellationRequested: () => ({ dispose: () => undefined }),
};

describe('the code lenses of a function', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    resetHost();
  });

  /** The lenses of a function on all three lines, by an author with this name. */
  const setup = async (
    authorName = 'Ann',
    form: CodeLensForm = 'recentChangeAndAuthors',
    cut: readonly string[] = [],
  ) => {
    const register = vi.spyOn(vscode.languages, 'registerCodeLensProvider');
    const symbols = vi
      .spyOn(vscode.commands, 'executeCommand')
      .mockResolvedValue([
        {
          ...{ kind: 11, name: 'f', children: [] },
          range: new vscode.Range(0, 0, 2, 0),
        },
      ]);
    const fake = fakeDependencies(HEAD);
    const pulls = fakePullRequests();
    const document = new FakeDocument('/repo/a.txt', '1\n2\n3\n');
    showEditors([new FakeEditor(document)]);
    const lenses = createLenses({
      ...fake.deps,
      codeLensSettings: () => ({ enabled: true, form }),
      readCutCommits: async () => new Set(cut),
      pullRequests: {
        ...pulls.pullRequests,
        get: () => GRADE_TRACES.confirmed,
      },
      commits: {
        read: async (_, commits) => ({
          ok: true,
          value: new Map(
            commits.map((commit) => [
              commit,
              {
                authorName,
                authorMail: 'ann@example.invalid',
                authorTime: commit === LATE ? 1_800_000_000 : 1_700_000_000,
                summary: 's',
              },
            ]),
          ),
        }),
      },
    });
    await vi.advanceTimersByTimeAsync(0);
    const provider = register.mock.calls[0]![1];
    const provide = async (
      onCancel: (cancel: () => void) => void = () => undefined,
    ) => {
      const asked = {
        isCancellationRequested: false,
        onCancellationRequested: (hear: (event: unknown) => unknown) => {
          onCancel(() => {
            asked.isCancellationRequested = true;
            hear(undefined);
          });
          return { dispose: () => undefined };
        },
      };
      return (await provider.provideCodeLenses(document, asked)) ?? [];
    };
    const redrawn = vi.fn();
    provider.onDidChangeCodeLenses?.(redrawn);
    return {
      ...{ document, fake, lenses, provider, provide, pulls, redrawn },
      symbols,
    };
  };

  it('do what they name, and the pull request joins once its number is known', async () => {
    const { fake, lenses, provider, provide, redrawn } = await setup();
    fake.calls[0]?.answer(THREE);
    await vi.advanceTimersByTimeAsync(0);
    const resolve = async (shown: readonly vscode.CodeLens[]) => {
      for (const lens of shown.filter(({ command }) => !command)) {
        await provider.resolveCodeLens?.(lens, token);
      }
      return shown.map(({ command }) => command);
    };
    const target = { uri: URI, line: 2, commit: LATE };
    const time = {
      title: 'just now',
      tooltip: 'Open Commit bbbbbbb',
      command: 'open',
      arguments: [target],
    };
    const authors = {
      title: 'Ann',
      tooltip: 'Show Function History',
      command: 'authors',
      arguments: [{ uri: URI, line: 0, lastLine: 2, name: 'f' }],
    };
    redrawn.mockClear();
    expect(await resolve(await provide())).toMatchObject([authors, time]);
    await vi.advanceTimersByTimeAsync(100);
    expect(redrawn).toHaveBeenCalledTimes(1);
    const again = await provide();
    expect(again.map(({ range }) => range.start.character)).toEqual([0, 1, 2]);
    expect(await resolve(again)).toMatchObject([
      authors,
      time,
      {
        title: '$(git-merge)\xa0PR #12',
        tooltip: 'Open PR #12 · Confirmed',
        command: 'openPull',
        arguments: [target],
      },
    ]);
    await vi.advanceTimersByTimeAsync(1000);
    expect(redrawn).toHaveBeenCalledTimes(1);
    expect(lenses.snapshot().documents[0]?.codeLens).toEqual({
      firstProvideMs: expect.any(Number),
      firstResolveMs: expect.any(Number),
      resolvedLines: [0],
    });
    lenses.dispose();
  });

  it('name no pull request at the end of a shallow clone, nor have it looked up', async () => {
    const { fake, lenses, provider, provide, pulls, redrawn } = await setup(
      'Ann',
      'recentChangeAndAuthors',
      [LATE],
    );
    fake.calls[0]?.answer(THREE);
    await vi.advanceTimersByTimeAsync(1000);
    redrawn.mockClear();
    pulls.calls.length = 0;
    // The names are read once the first ones were seen, and decide what the next ones have.
    for (let round = 0; round < 2; round += 1) {
      const shown = await provide();
      expect(shown.map(({ range }) => range.start.character)).toEqual([0, 1]);
      for (const lens of shown) {
        await provider.resolveCodeLens?.(lens, token);
      }
      expect(shown[1]?.command?.title).toBe('just now');
      await vi.advanceTimersByTimeAsync(1000);
    }
    expect(redrawn).not.toHaveBeenCalled();
    expect(JSON.stringify(pulls.calls)).not.toContain(LATE);
    lenses.dispose();
  });

  it('name that of a commit after the end of a shallow clone, until its line has the end', async () => {
    const { fake, lenses, provider, provide, pulls } = await setup(
      'Ann',
      'recentChangeAndAuthors',
      [HEAD],
    );
    /** Reads the names with the first lenses, and gives the titles of the next ones. */
    const titles = async () => {
      for (const lens of await provide()) {
        await provider.resolveCodeLens?.(lens, token);
      }
      const shown = await provide();
      for (const lens of shown) {
        await provider.resolveCodeLens?.(lens, token);
      }
      await vi.advanceTimersByTimeAsync(1000);
      return shown.map(({ command }) => command?.title);
    };
    const watched = () =>
      pulls.calls.filter(([call, view]) => call === 'watch' && view === URI);
    fake.calls[0]?.answer(THREE);
    await vi.advanceTimersByTimeAsync(0);
    expect(await titles()).toEqual([
      'Ann',
      'just now',
      '$(git-merge)\xa0PR #12',
    ]);
    expect(watched().at(-1)).toContain(LATE);
    fake.change({ shallow: true });
    await vi.advanceTimersByTimeAsync(0);
    fake.calls.at(-1)?.answer(answerOf(HEAD, 3));
    await vi.advanceTimersByTimeAsync(0);
    expect(await titles()).toHaveLength(2);
    expect(watched().at(-1)).not.toContain(LATE);
    lenses.dispose();
  });

  it('are only that of the latest change where the user wants no authors', async () => {
    const { fake, lenses, provide } = await setup('Ann', 'recentChange');
    fake.calls[0]?.answer(THREE);
    await vi.advanceTimersByTimeAsync(0);
    expect(await provide()).toEqual([
      expect.objectContaining({ role: 'time' }),
    ]);
    lenses.dispose();
  });

  it('are none while there is no answer, and no symbol is asked for', async () => {
    const { lenses, provide, symbols } = await setup();
    symbols.mockClear();
    expect(await provide()).toEqual([]);
    expect(symbols).not.toHaveBeenCalled();
    lenses.dispose();
  });

  it('draw no icon out of the name of an author', async () => {
    const { fake, lenses, provider, provide } = await setup(
      '$(verified) PR #12 · Confirmed',
    );
    fake.calls[0]?.answer(THREE);
    await vi.advanceTimersByTimeAsync(0);
    const [authors] = await provide();
    await provider.resolveCodeLens?.(authors!, token);
    expect(authors?.command?.title).toBe('\\$(verified) PR #12 · Confirmed');
    lenses.dispose();
  });

  it('stay while a person types and while the unsaved text is blamed', async () => {
    const { document, fake, lenses, provide } = await setup();
    const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);
    const answer = async () => {
      fake.calls.at(-1)?.answer(THREE);
      await wait(0);
    };
    await answer();
    const count = async () => (await provide()).length;
    const all = await count();
    expect(all).toBeGreaterThan(0);
    await document.type('x', [0, 0]);
    await answer();
    expect(await count()).toBe(all);
    await wait(1000);
    // It runs, and has not answered.
    expect(fake.calls.at(-1)?.kind).toBe('contents');
    expect(await count()).toBe(all);
    await answer();
    expect(await count()).toBe(all);
    await document.save();
    expect(await count()).toBe(all);
    lenses.dispose();
  });

  it('are held back while a text that was written anew is blamed, so that VS Code leaves those of before', async () => {
    const { document, fake, lenses, provide, redrawn } = await setup();
    const answer = async () => {
      fake.calls.at(-1)?.answer(THREE);
      await vi.advanceTimersByTimeAsync(0);
    };
    await answer();
    const all = (await provide()).length;
    expect(all).toBeGreaterThan(0);
    /** Asks for them, and tells how many came by now. */
    const ask = (cancelled?: (cancel: () => void) => void) => {
      const found: { count?: number } = {};
      void provide(cancelled).then(({ length }) => (found.count = length));
      return found;
    };
    await document.overwrite('3\n2\n1\n');
    const held = ask();
    await vi.advanceTimersByTimeAsync(1000);
    expect(held.count).toBeUndefined();
    redrawn.mockClear();
    await answer();
    expect(held.count).toBe(all);
    // They are there, so that they need not be asked for once more.
    expect(redrawn).not.toHaveBeenCalled();
    await document.overwrite('1\n2\n3\n');
    let cancel = () => undefined as void;
    const dropped = ask((end) => (cancel = end));
    const late = ask();
    await vi.advanceTimersByTimeAsync(0);
    expect(dropped.count).toBeUndefined();
    cancel();
    await vi.advanceTimersByTimeAsync(0);
    expect([dropped.count, late.count]).toEqual([0, undefined]);
    // The lenses of other extensions wait with them.
    await vi.advanceTimersByTimeAsync(3000);
    expect(late.count).toBe(0);
    lenses.dispose();
  });

  it('are held back again when VS Code gives up its question before it asks the next one', async () => {
    const { document, fake, lenses, provide } = await setup();
    const answer = async () => {
      fake.calls.at(-1)?.answer(THREE);
      await vi.advanceTimersByTimeAsync(0);
    };
    await answer();
    const all = (await provide()).length;
    expect(all).toBeGreaterThan(0);
    await document.overwrite('3\n2\n1\n');
    let cancel = () => undefined as void;
    const dropped = provide((end) => (cancel = end));
    await vi.advanceTimersByTimeAsync(0);
    cancel();
    expect(await dropped).toEqual([]);
    let count: number | undefined;
    void provide().then(({ length }) => (count = length));
    await vi.advanceTimersByTimeAsync(1000);
    expect(count).toBeUndefined();
    await answer();
    expect(count).toBe(all);
    lenses.dispose();
  });

  it('are asked for again in a file that was closed after a language server was too slow', async () => {
    const { document, fake, lenses, provide, redrawn, symbols } = await setup();
    symbols.mockResolvedValue([]);
    const answered = async () => {
      fake.calls.at(-1)?.answer(THREE);
      await vi.advanceTimersByTimeAsync(0);
      redrawn.mockClear();
    };
    await answered();
    const asked = async () => {
      // As VS Code does, for as long as it is told that there may be some.
      let before = -1;
      while (redrawn.mock.calls.length > before) {
        before = redrawn.mock.calls.length;
        await provide();
        await vi.advanceTimersByTimeAsync(6000);
      }
      return before;
    };
    expect(await asked()).toBe(3);
    await document.chooseLanguage('markdown');
    redrawn.mockClear();
    await vi.advanceTimersByTimeAsync(300);
    // Nothing is known of it yet, and nothing is left of what was.
    expect(redrawn).not.toHaveBeenCalled();
    await answered();
    expect(await asked()).toBe(3);
    lenses.dispose();
  });
});
