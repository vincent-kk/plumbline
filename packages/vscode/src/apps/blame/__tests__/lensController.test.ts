// filid:contract AC-blame-view-controller
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import { createCommitReads } from '#vscode/tools/commit-facts/lib/reads/createCommitReads';
import { PALETTE } from '#vscode/tools/palette';
import { createBlame } from '../lib/controller/createBlame';
import { createBlameAlone } from './helpers/createBlameAlone';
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

const M = 'a'.repeat(40);

describe('the lens controller', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    resetHost();
  });

  it('stops the work of a document VS Code closed', async () => {
    const { deps, calls } = fakeDependencies(M);
    const document = new FakeDocument('/repo/a.txt', 'one\ntwo\n');
    showEditors([new FakeEditor(document)]);
    const blame = createBlameAlone(deps);
    await vi.advanceTimersByTimeAsync(0);
    expect(calls[0]?.signal?.aborted).toBe(false);
    await document.close();
    expect(calls[0]?.signal?.aborted).toBe(true);
    blame.dispose();
  });

  it('blames what had no blame when the window gets the focus back, and not when it loses it', async () => {
    const { calls, deps } = fakeDependencies(M);
    const document = new FakeDocument('/repo/a.txt', 'one\ntwo\n');
    showEditors([new FakeEditor(document)]);
    const blame = createBlameAlone(deps);
    await vi.advanceTimersByTimeAsync(0);
    fire('windowState', { focused: false, active: false });
    fire('windowState', { focused: true, active: true });
    // What had no blame can have one by now, as a file that was renamed and is staged since.
    await vi.advanceTimersByTimeAsync(0);
    expect(calls).toHaveLength(1);
    calls[0]?.fail({ kind: 'not-blameable' });
    await vi.advanceTimersByTimeAsync(0);
    fire('windowState', { focused: false, active: false });
    await vi.advanceTimersByTimeAsync(0);
    expect(calls).toHaveLength(1);
    fire('windowState', { focused: true, active: true });
    await vi.advanceTimersByTimeAsync(0);
    expect(calls).toHaveLength(2);
    calls[1]?.answer(answerOf(M, 2));
    await vi.advanceTimersByTimeAsync(0);
    fire('windowState', { focused: true, active: true });
    await vi.advanceTimersByTimeAsync(0);
    expect(calls).toHaveLength(2);
    blame.dispose();
  });

  it('blames a shown document again that VS Code closed and opened for another language', async () => {
    const { deps, calls } = fakeDependencies(M);
    const document = new FakeDocument('/repo/a.txt', 'one\ntwo\n');
    showEditors([new FakeEditor(document)]);
    const blame = createBlameAlone(deps);
    await vi.advanceTimersByTimeAsync(0);
    calls[0]?.answer(answerOf(M, 2));
    await vi.advanceTimersByTimeAsync(0);
    await document.chooseLanguage('markdown');
    await vi.advanceTimersByTimeAsync(0);
    expect(calls).toHaveLength(2);
    // One that is not shown waits until it is.
    await new FakeDocument('/repo/b.txt', 'one\n').open();
    await vi.advanceTimersByTimeAsync(0);
    expect(calls).toHaveLength(2);
    blame.dispose();
  });

  it('cancels the fetch of a document VS Code closed, and says nothing about it', async () => {
    const { deps, calls } = fakeDependencies(M);
    const logged: string[] = [];
    const document = new FakeDocument('/repo/a.txt', 'one\ntwo\n');
    showEditors([new FakeEditor(document)]);
    const blame = createBlameAlone({
      ...deps,
      log: (line) => logged.push(line),
      engine: {
        ...deps.engine,
        fetchAndBlame: (wt, path, head, signal) => {
          void deps.engine.fetchAndBlame(wt, path, head, signal);
          return new Promise((resolve) =>
            signal?.addEventListener('abort', () =>
              resolve({ ok: false, error: { kind: 'cancelled' } }),
            ),
          );
        },
      },
    });
    await vi.advanceTimersByTimeAsync(0);
    calls[0]?.answer(answerOf(M, 2));
    await vi.advanceTimersByTimeAsync(0);
    const fetching = blame.fetchActive();
    const signal = calls.at(-1)?.signal;
    expect(signal?.aborted).toBe(false);
    await document.close();
    expect(signal?.aborted).toBe(true);
    await fetching;
    expect(logged).toEqual([]);
    blame.dispose();
  });

  it('moves the table of a document that `Revert File` brought to its saved text before the refresh answers', async () => {
    const { deps, calls } = fakeDependencies(M);
    const document = new FakeDocument('/repo/a.txt', 'one\ntwo\n');
    showEditors([new FakeEditor(document, 1)]);
    const blame = createBlameAlone(deps);
    await vi.advanceTimersByTimeAsync(0);
    calls[0]?.answer(answerOf(M, 2));
    await vi.advanceTimersByTimeAsync(0);
    await document.type('top\n', [0, 0]);
    const before = calls.length;
    await document.revert();
    await vi.advanceTimersByTimeAsync(100);
    expect(calls.slice(before).map((call) => call.kind)).toEqual(['file']);
    expect(blame.snapshot().documents[0]?.lineCommits).toBe('1+2:aaaaaaa');
    blame.dispose();
  });

  it.each<[string, (document: FakeDocument) => Promise<unknown>]>([
    ['undone', (document) => document.undo()],
    ['saved', (document) => document.save()],
    [
      'saved after a second letter',
      async (document) => {
        await document.type('y', [0, 0]);
        await document.save();
      },
    ],
  ])('blames a text once more that was %s', async (_, act) => {
    const { deps, calls } = fakeDependencies(M);
    const document = new FakeDocument('/repo/a.txt', 'one\ntwo\n');
    showEditors([new FakeEditor(document)]);
    const blame = createBlameAlone(deps);
    const settled = async () => {
      await vi.advanceTimersByTimeAsync(0);
      calls.at(-1)?.answer(answerOf(M, 2));
      await vi.advanceTimersByTimeAsync(0);
    };
    await settled();
    const lineEnd = () => blame.snapshot().documents[0]?.lineEndText;
    const files = () => calls.filter(({ kind }) => kind === 'file').length;
    for (const round of [1, 2]) {
      await document.type('x', [0, 0]);
      await vi.advanceTimersByTimeAsync(0);
      expect(lineEnd()).toBe('You, just now · Not committed yet');
      const before = files();
      await act(document);
      await vi.advanceTimersByTimeAsync(100);
      await settled();
      expect(lineEnd()).toMatch(/^Ann, /);
      expect(files() - before, `round ${round}`).toBe(1);
    }
    // The same text can be saved once more, as over what another program wrote.
    const before = files();
    await document.save();
    await vi.advanceTimersByTimeAsync(100);
    await settled();
    expect(files() - before).toBe(1);
    blame.dispose();
  });

  it('keeps the lines that nobody touched while the first letters are typed', async () => {
    const { deps, calls } = fakeDependencies(M);
    const document = new FakeDocument('/repo/a.txt', 'one\ntwo\n');
    showEditors([new FakeEditor(document, 1)]);
    const blame = createBlameAlone(deps);
    const settled = async () => {
      await vi.advanceTimersByTimeAsync(0);
      calls.at(-1)?.answer(answerOf(M, 2));
      await vi.advanceTimersByTimeAsync(0);
    };
    await settled();
    await document.type('x', [0, 0]);
    await settled();
    await document.type('y', [0, 1]);
    const { documents } = blame.snapshot();
    blame.dispose();
    expect(documents[0]?.lineCommits).toBe('1+1:0000000 2+1:aaaaaaa');
  });

  it.each<[string, { closes?: true; staysOpen?: true }]>([
    ['that a tab before it covered', {}],
    ['in the place of a preview that had taken its own', { closes: true }],
    ['in a new half of a split', { staysOpen: true }],
    ['that was closed and is opened again', { closes: true, staysOpen: true }],
  ])(
    'draws the line end in an editor of a file %s, with the cursor where it was',
    async (_, { closes, staysOpen }) => {
      const { deps, calls } = fakeDependencies(M);
      const document = new FakeDocument('/repo/a.txt', 'one\ntwo\n');
      const first = new FakeEditor(document);
      showEditors([first]);
      const blame = createBlameAlone(deps);
      const answer = async () => {
        await vi.advanceTimersByTimeAsync(0);
        calls.at(-1)?.answer(answerOf(M, 2));
        await vi.advanceTimersByTimeAsync(0);
      };
      await answer();
      const show = async (...editors: FakeEditor[]) => {
        showEditors(editors);
        fire('visibleEditors', editors);
        await vi.advanceTimersByTimeAsync(0);
      };
      const other = new FakeEditor(new FakeDocument('/repo/b.txt', 'one\n'));
      if (!staysOpen) {
        await show(other);
      }
      if (closes) {
        await show();
        await document.close();
      }
      // VS Code tells of no other place of the cursor, since it is at the beginning.
      const again = new FakeEditor(document);
      await show(...(staysOpen && !closes ? [first, again] : [again]));
      if (closes) {
        await answer();
      }
      const texts = again.drawn.flatMap(({ ranges }) =>
        ranges.flatMap((range) =>
          'renderOptions' in range
            ? [range.renderOptions?.after?.contentText]
            : [],
        ),
      );
      expect(texts).toContainEqual(expect.stringMatching(/^Ann, /));
      blame.dispose();
    },
  );

  it('tells of a changed repository before it reads it again', async () => {
    const { change, deps } = fakeDependencies(M);
    const order: string[] = [];
    const document = new FakeDocument('/repo/a.txt', 'one\ntwo\n');
    showEditors([new FakeEditor(document)]);
    const blame = createBlame({
      ...deps,
      readHead: (...asked) => {
        order.push('read');
        return deps.readHead(...asked);
      },
      ownCommits: () => [],
      userName: async () => 'Ann (You)',
      commitReads: createCommitReads(deps),
      commitsBeside: () => [],
    });
    await vi.advanceTimersByTimeAsync(0);
    order.length = 0;
    // What others keep of it would else be shown beside the new answer.
    blame.onChange(({ kind }) => order.push(kind));
    change({ head: true });
    await vi.advanceTimersByTimeAsync(0);
    expect(order.slice(0, 2)).toEqual(['repository', 'read']);
    blame.dispose();
  });

  it('gives the bands the colors of a theme of another kind', () => {
    const blame = createBlameAlone(fakeDependencies(M).deps);
    const made = vi.spyOn(vscode.window, 'createTextEditorDecorationType');
    fire('colorTheme', { kind: vscode.ColorThemeKind.HighContrast });
    expect(made.mock.calls.map(([given]) => given.overviewRulerColor)).toEqual([
      ...PALETTE.highContrast.shades,
      PALETTE.highContrast.apart,
    ]);
    made.mockRestore();
    blame.dispose();
  });
});
