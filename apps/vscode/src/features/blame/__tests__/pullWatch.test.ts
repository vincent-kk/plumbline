// filid:contract AC-blame-view-pull-watch
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import { createBlameAlone } from './helpers/createBlameAlone';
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

describe('the commits that are looked up', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    resetHost();
  });

  /** Lenses over a blamed document of 100 lines, shown in `editors` editors. */
  const setup = async (editors = 1, beside: readonly number[] = []) => {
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
    const blame = createBlameAlone({
      ...fake.deps,
      pullRequests: pulls.pullRequests,
      hoverSettings: () => setting,
      // What others show on these lines, each with the commit of its ten.
      commitsBeside: (_, ranges) =>
        beside
          .filter((line) =>
            ranges.some(({ start, end }) => line >= start && line <= end),
          )
          .map((line) => id(String(Math.floor(line / 10)))),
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
    });
    await vi.advanceTimersByTimeAsync(0);
    fake.calls[0]?.answer(TEN);
    await vi.advanceTimersByTimeAsync(0);
    return { fake, pulls, blame, shown, setting, logged };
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

  it('are that of the cursor line and no other visible one, once scrolling pauses', async () => {
    const { pulls, blame, shown } = await setup();
    await scroll(shown[0], 9, 10, 299);
    expect(pulls.calls).toEqual([]);
    await scroll(shown[0], 40, 49, 260);
    await scroll(shown[0], 59, 70, 299);
    expect(pulls.calls).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    expect(pulls.calls).toEqual([['watch', URI, id('0')]]);
    expect(pulls.knownOnly.get(URI)).toEqual([]);
    blame.dispose();
  });

  it('are asked once for a document in two editors, and follow the cursor', async () => {
    const { pulls, blame, shown } = await setup(2);
    await scroll(shown[0], 0, 5);
    pulls.calls.length = 0;
    await scroll(shown[1], 80, 85);
    expect(pulls.calls).toHaveLength(1);
    expect(new Set(pulls.calls[0])).toEqual(new Set(['watch', URI, id('0')]));
    pulls.calls.length = 0;
    shown[0]!.selection = new vscode.Selection(35, 0, 35, 0);
    fire('selection', { textEditor: shown[0] });
    await vi.advanceTimersByTimeAsync(300);
    expect(pulls.calls[0]).toContain(id('3'));
    shown[1]!.selection = new vscode.Selection(95, 0, 95, 0);
    fire('selection', { textEditor: shown[1] });
    await vi.advanceTimersByTimeAsync(300);
    expect(pulls.calls.at(-1)).toContain(id('9'));
    blame.dispose();
  });

  it('are also those that others show on visible lines', async () => {
    const { pulls, blame, shown } = await setup(1, [85]);
    await scroll(shown[0], 85, 90);
    expect(new Set(pulls.calls.at(-1))).toEqual(
      new Set(['watch', URI, id('0'), id('8')]),
    );
    await scroll(shown[0], 0, 19);
    expect(pulls.calls.at(-1)).toEqual(['watch', URI, id('0')]);
    blame.dispose();
  });

  it('are with whole-file blame that of a hover, and the visible ones as far as they are known', async () => {
    const register = vi.spyOn(vscode.languages, 'registerHoverProvider');
    const { pulls, blame, shown } = await setup();
    const { document } = shown[0]!;
    await scroll(shown[0], 40, 59);
    blame.toggleFileBlame({ uri: URI, line: 0 });
    await vi.advanceTimersByTimeAsync(300);
    expect(pulls.calls.at(-1)).toEqual(['watch', URI, id('0')]);
    expect(pulls.knownOnly.get(URI)).toEqual([id('4'), id('5')]);
    const { provideHover } = register.mock.calls[0]![1];
    const token = {
      isCancellationRequested: false,
      onCancellationRequested: () => ({ dispose: () => undefined }),
    };
    const at = new vscode.Position(45, 1);
    const hovering = provideHover(
      document as unknown as vscode.TextDocument,
      at,
      token,
    );
    const view = 'plumbline.hover';
    const hovered = () => pulls.calls.filter(([, name]) => name === view);
    await vi.advanceTimersByTimeAsync(299);
    expect(hovered()).toEqual([]);
    // Another one before the pointer rested takes its place.
    const next = provideHover(
      document as unknown as vscode.TextDocument,
      new vscode.Position(55, 1),
      token,
    );
    await vi.advanceTimersByTimeAsync(299);
    expect(hovered()).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    expect(hovered()).toEqual([['watch', view, id('5')]]);
    await vi.advanceTimersByTimeAsync(1000);
    await Promise.all([hovering, next]);
    // A scroll does not end its lookup; hiding the document does.
    await scroll(shown[0], 50, 69);
    expect(pulls.calls).not.toContainEqual(['unwatch', view]);
    showEditors([]);
    fire('visibleEditors', []);
    await vi.advanceTimersByTimeAsync(300);
    expect(pulls.calls).toContainEqual(['unwatch', view]);
    blame.dispose();
  });

  it.each([
    ['a hover that rests', () => undefined, 1],
    [
      'a hover whose document was hidden',
      () => {
        showEditors([]);
        fire('visibleEditors', []);
      },
      0,
    ],
    [
      'a hover after which the blame ended',
      (blame: vscode.Disposable) => blame.dispose(),
      0,
    ],
  ])('are that of %s, if any', async (_, act, count) => {
    const register = vi.spyOn(vscode.languages, 'registerHoverProvider');
    const { pulls, blame, shown } = await setup();
    const { provideHover } = register.mock.calls.at(-1)![1];
    // The first ten lines have the id of what is not committed.
    const line = 15;
    shown[0]!.selection = new vscode.Selection(line, 0, line, 0);
    void provideHover(
      shown[0]!.document as unknown as vscode.TextDocument,
      new vscode.Position(line, 1),
      {
        isCancellationRequested: false,
        onCancellationRequested: () => ({ dispose: () => undefined }),
      },
    );
    await vi.advanceTimersByTimeAsync(100);
    act(blame);
    await vi.advanceTimersByTimeAsync(200);
    const hovered = pulls.calls.filter(
      ([call, name]) => call === 'watch' && name === 'plumbline.hover',
    );
    expect(hovered).toHaveLength(count);
    blame.dispose();
  });

  it('are none of a document that is hidden, and none after the blame ended', async () => {
    const { pulls, blame, shown } = await setup();
    await vi.advanceTimersByTimeAsync(300);
    pulls.calls.length = 0;
    showEditors([]);
    fire('visibleEditors', []);
    await vi.advanceTimersByTimeAsync(300);
    expect(pulls.calls).toEqual([['unwatch', URI]]);
    await vi.advanceTimersByTimeAsync(0);
    fire('visibleEditors', []);
    await vi.advanceTimersByTimeAsync(300);
    expect(pulls.calls).toHaveLength(1);
    showEditors(shown);
    fire('visibleEditors', shown);
    await vi.advanceTimersByTimeAsync(300);
    expect(pulls.calls).toHaveLength(2);
    fire('visibleEditors', shown);
    blame.dispose();
    await vi.advanceTimersByTimeAsync(300);
    expect(pulls.calls).toHaveLength(2);
  });

  it('stay wanted while another document takes the place of the first', async () => {
    const { fake, pulls, blame } = await setup();
    await vi.advanceTimersByTimeAsync(300);
    const other = new FakeEditor(
      new FakeDocument('/repo/b.txt', 'x\n'.repeat(100)),
    );
    pulls.calls.length = 0;
    showEditors([other]);
    fire('visibleEditors', [other]);
    await vi.advanceTimersByTimeAsync(0);
    fake.calls.at(-1)?.answer(TEN);
    await vi.advanceTimersByTimeAsync(300);
    expect(pulls.calls.map(([call, uri]) => [call, uri])).toEqual([
      ['watch', 'file:///repo/b.txt'],
      ['unwatch', URI],
    ]);
    blame.dispose();
  });

  it('are asked again when the user wants it', async () => {
    const { pulls, blame } = await setup();
    pulls.calls.length = 0;
    blame.lookUpPullRequest({ uri: URI, line: 25 });
    blame.lookUpPullRequest({ uri: 'file:///repo/other.txt', line: 1 });
    expect(pulls.calls).toEqual([['ask', id('2')]]);
    blame.dispose();
  });

  it('are judged again after a reference change, and when a git folder came back', async () => {
    const { fake, pulls, blame, shown } = await setup();
    await vi.advanceTimersByTimeAsync(300);
    pulls.calls.length = 0;
    const told = () =>
      pulls.calls.filter(([name]) => name === 'refsChanged').length;
    fake.change({ head: true });
    expect(told()).toBe(0);
    fake.change({ refs: true });
    expect(told()).toBe(1);
    // These give the same commits another history.
    fake.change({ shallow: true });
    fake.change({ grafts: true });
    expect(told()).toBe(3);
    // The watch opens again by itself, and tells what changed.
    fake.change({ stopped: true });
    expect(told()).toBe(3);
    fake.change({ gone: true });
    await shown[0]!.document.save();
    await vi.advanceTimersByTimeAsync(0);
    expect(told()).toBe(4);
    blame.dispose();
  });
});
