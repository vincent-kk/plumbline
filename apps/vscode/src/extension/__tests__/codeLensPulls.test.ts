// filid:contract AC-extension-code-lens-pulls
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import { createLenses } from '../lib/lenses/createLenses';
import {
  answerOf,
  fakeDependencies,
} from '#vscode/__tests__/helpers/fakeDependencies';
import { FakeEditor } from '#vscode/__tests__/helpers/fakeEditor';
import { FakeDocument } from '#vscode/__tests__/helpers/fakeDocument';
import { fakePullRequests } from '#vscode/tools/pull-words/__tests__/helpers/fakePullRequests';
import {
  fire,
  resetHost,
  showEditors,
} from '#vscode/__tests__/helpers/fakeVscode';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const HEAD = 'a'.repeat(40);
const id = (letter: string) => letter.repeat(40);
const URI = 'file:///repo/a.txt';
/** Ten commits of ten lines each: `0…` on lines 1 to 10, `1…` on 11 to 20, and so on. */
const TEN = {
  ...answerOf(HEAD, 100),
  blame: {
    lineCount: 100,
    groups: Array.from({ length: 10 }, (_, i) => ({
      commit: id(String(i)),
      origLine: 1,
      finalLine: i * 10 + 1,
      count: 10,
    })),
  },
};

describe('the pull requests of the code lenses', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    resetHost();
  });

  /** Lenses over a blamed document of 100 lines, shown in `editors` editors. */
  const setup = async (editors = 1) => {
    const fake = fakeDependencies(HEAD);
    const pulls = fakePullRequests();
    const setting = { showAuthorPicture: true };
    const logged: string[] = [];
    const document = new FakeDocument('/repo/a.txt', 'x\n'.repeat(100));
    const shown = Array.from(
      { length: editors },
      () => new FakeEditor(document),
    );
    showEditors(shown);
    const lenses = createLenses({
      ...fake.deps,
      pullRequests: pulls.pullRequests,
      hoverSettings: () => setting,
      log: (line) => void logged.push(line),
      commits: {
        read: async (_, commits) => ({
          ok: true,
          // The later the line, the later its commit.
          value: new Map(
            commits.map((commit) => [
              commit,
              {
                authorName: 'Ann',
                authorMail: 'ann@example.invalid',
                authorTime: Number(commit[0]),
                summary: commit,
              },
            ]),
          ),
        }),
      },
      codeLensSettings: () => ({ enabled: true, form: 'recentChange' }),
    });
    await vi.advanceTimersByTimeAsync(0);
    fake.calls[0]?.answer(TEN);
    await vi.advanceTimersByTimeAsync(0);
    return { fake, pulls, lenses, shown, setting, logged };
  };
  const scroll = async (
    editor: FakeEditor | undefined,
    first: number,
    last: number,
    ms = 300,
  ) => {
    if (editor !== undefined) {
      editor.visibleRanges = [new vscode.Range(first, 0, last, 0)];
      fire('visibleRanges', { textEditor: editor });
    }
    await vi.advanceTimersByTimeAsync(ms);
  };

  it('are looked up with that of the cursor while their lines are visible, until the document closes', async () => {
    const symbol = {
      kind: 11,
      range: new vscode.Range(85, 0, 95, 0),
      children: [],
    };
    vi.spyOn(vscode.commands, 'executeCommand').mockResolvedValue([symbol]);
    const register = vi.spyOn(vscode.languages, 'registerCodeLensProvider');
    const { fake, pulls, lenses, shown } = await setup();
    const provider = register.mock.calls[0]![1];
    const { document } = shown[0]!;
    const token = {
      isCancellationRequested: false,
      onCancellationRequested: () => ({ dispose: () => undefined }),
    };
    const [lens] = (await provider.provideCodeLenses(document, token)) ?? [];
    await vi.advanceTimersByTimeAsync(300);
    expect(pulls.calls.at(-1)).not.toContain(id('9'));
    await provider.resolveCodeLens?.(lens!, token);
    await vi.advanceTimersByTimeAsync(300);
    expect(pulls.calls.at(-1)).not.toContain(id('9'));
    shown[0]!.selection = new vscode.Selection(50, 0, 50, 0);
    await scroll(shown[0], 85, 85);
    expect(new Set(pulls.calls.at(-1))).toEqual(
      new Set(['watch', URI, id('5'), id('9')]),
    );
    shown[0]!.selection = new vscode.Selection(0, 0, 0, 0);
    await scroll(shown[0], 0, 19);
    expect(pulls.calls.at(-1)).toEqual(['watch', URI, id('0')]);
    await scroll(shown[0], 85, 85);
    await document.close();
    fire('visibleEditors', shown);
    await vi.advanceTimersByTimeAsync(0);
    fake.calls.at(-1)?.answer(TEN);
    await vi.advanceTimersByTimeAsync(300);
    expect(pulls.calls.at(-1)).toEqual(['watch', URI, id('0')]);
    vi.restoreAllMocks();
    lenses.dispose();
  });
});
