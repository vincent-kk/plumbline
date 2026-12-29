// filid:contract AC-pr-review-dimming
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import {
  fire,
  resetHost,
  showEditors,
  window as host,
  workspace,
} from '#vscode/__tests__/helpers/fakeVscode';
import { FakeDocument } from '#vscode/__tests__/helpers/fakeDocument';
import type { CommentVerdict } from '@plumbline/core/features/pull-request/diff';
import { createDimming, type Dimming } from '../lib/dimming/createDimming';
import { judgeOnly, reviewSetup } from './helpers/reviewSetup';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const LINES = 30;
type Uri = ReturnType<typeof vscode.Uri.file>;
const [LEFT, RIGHT, OTHER] = ['/old', '/new', '/other'].map((path) =>
  vscode.Uri.file(path),
) as [Uri, Uri, Uri];
const PAIR = { left: String(LEFT), right: String(RIGHT) };
/** Gives a text of so many lines, in which some are empty. */
const textOf = (lineCount: number, empty: readonly number[] = []) =>
  Array.from({ length: lineCount }, (_, line) =>
    empty.includes(line) ? '' : 'f();',
  ).join('\n');
const TEXT = textOf(LINES);
const JUDGED: CommentVerdict = {
  isHead: (text) => text === TEXT,
  ...{ kind: 'judged', isCommentsOnly: false },
  changes: [
    { base: { start: 2, end: 3 }, head: { start: 4, end: 7 } },
    { base: { start: 10, end: 10 }, head: { start: 20, end: 21 } },
  ],
};
const at = (line: number) => new vscode.Selection(line, 0, line, 0);

/** An editor that remembers its decorations, as the first and last line of each. */
function editorOf(uri: Uri, viewColumn?: number, text = TEXT) {
  const shown = new Map<string, string[]>();
  const editor = {
    document: new FakeDocument(uri, text),
    ...{ viewColumn, selections: [at(0)] },
    setDecorations: (
      { options }: { options: { opacity?: string } },
      ranges: readonly vscode.Range[],
    ) => {
      shown.set(
        options.opacity === undefined ? 'told' : 'faint',
        ranges.map(({ start, end }) => `${start.line}-${end.line}`),
      );
    },
  };
  const read = (kind: string) => shown.get(kind) ?? [];
  return { editor, faint: () => read('faint'), told: () => read('told') };
}
/** Opens these alone, as their only editors. */
const showOnly = (...shown: readonly ReturnType<typeof editorOf>[]) => {
  workspace.textDocuments = [];
  showEditors(shown.map(({ editor }) => editor));
};
const compared = (left: Uri, right: Uri) => {
  const activeTab = {
    input: new vscode.TabInputTextDiff(left, right),
    label: '',
  };
  return { activeTab, tabs: [activeTab] };
};

describe('a comparison that a row has opened', () => {
  let dimming: Dimming;
  let left: ReturnType<typeof editorOf>;
  let right: ReturnType<typeof editorOf>;
  beforeEach(() => {
    dimming = createDimming();
    [left, right] = [editorOf(LEFT), editorOf(RIGHT)];
    host.tabGroups.all = [compared(LEFT, RIGHT)];
    showEditors([right.editor, left.editor]);
  });
  afterEach(() => {
    dimming.dispose();
    resetHost();
    vi.restoreAllMocks();
  });
  const follow = (verdict: CommentVerdict = JUDGED) =>
    dimming.follow(PAIR, async () => verdict);

  it('dims the judged lines of each side, and says once for each place why', async () => {
    await follow();
    expect([left.faint(), left.told()]).toEqual([['2-2'], ['2-2']]);
    expect([right.faint(), right.told()]).toEqual([
      ['4-6', '20-20'],
      ['4-4', '20-20'],
    ]);
  });

  it('says so in a mark with a border, which no comment has', () => {
    const made = vi.spyOn(vscode.window, 'createTextEditorDecorationType');
    createDimming().dispose();
    const marks = made.mock.calls.flatMap(([{ after }]) => after ?? []);
    expect(marks).toEqual([
      expect.objectContaining({
        contentText: 'comments only',
        border: expect.stringMatching(/^1px solid /),
      }),
    ]);
  });

  /** Puts the cursors of both sides into these lines, and gives what is faint on each. */
  const read = (inLeft: number, inRight: number) => {
    left.editor.selections = [at(inLeft)];
    right.editor.selections = [at(inRight)];
    fire('selection', {});
    return [left.faint(), right.faint()];
  };

  it('has the letters as usual on both sides of a change where one of them has its cursor', async () => {
    await follow();
    const all = [['2-2'], ['4-6', '20-20']];
    expect([read(0, 3), read(1, 7), read(3, 19)]).toEqual([all, all, all]);
    const first = [[], ['20-20']];
    expect([read(0, 4), read(0, 6), read(2, 0)]).toEqual([first, first, first]);
    expect(read(0, 20)).toEqual([['2-2'], ['4-6']]);
    expect(right.told()).toEqual(['4-4', '20-20']);
    // The button to the next change moves the right cursor, whichever side has the focus.
    host.activeTextEditor = left.editor;
    expect(read(0, 4)).toEqual(first);
    host.activeTextEditor = editorOf(RIGHT, 2).editor;
    fire('activeEditor', host.activeTextEditor);
    expect([left.faint(), right.faint()]).toEqual(all);
  });

  it('takes both sides from the same change, also below one that has only a left side', async () => {
    await follow({
      ...JUDGED,
      changes: [
        { base: { start: 2, end: 3 }, head: { start: 4, end: 4 } },
        { base: { start: 8, end: 9 }, head: { start: 9, end: 10 } },
      ],
    });
    expect(read(0, 9)).toEqual([['2-2'], []]);
    expect(read(2, 0)).toEqual([['8-8'], ['9-9']]);
    // The line below what is gone is none of it.
    expect(read(0, 4)).toEqual([['2-2', '8-8'], ['9-9']]);
  });

  it('is not dimmed in an editor of its own, nor in another comparison', async () => {
    const own = editorOf(RIGHT, 2);
    showEditors([own.editor, right.editor]);
    await follow();
    expect([own.faint(), right.faint().length]).toEqual([[], 2]);
    // VS Code draws the next tab in the same editors.
    host.tabGroups.all = [compared(OTHER, RIGHT)];
    fire('tabs', {});
    expect([right.faint(), right.told()]).toEqual([[], []]);
    host.tabGroups.all = [compared(LEFT, RIGHT)];
    fire('visibleEditors', []);
    expect(right.faint()).toHaveLength(2);
    // Nothing tells which of the two this editor is in.
    host.tabGroups.all = [compared(LEFT, RIGHT), compared(OTHER, RIGHT)];
    fire('tabs', {});
    expect(right.faint()).toEqual([]);
  });

  it('is dimmed in each group that shows it', async () => {
    host.tabGroups.all = [compared(LEFT, RIGHT), compared(LEFT, RIGHT)];
    const [left2, right2] = [editorOf(LEFT), editorOf(RIGHT)];
    showEditors([right, left, right2, left2].map(({ editor }) => editor));
    await follow();
    expect([left, left2].map((one) => one.faint())).toEqual([['2-2'], ['2-2']]);
    expect(right2.faint()).toEqual(right.faint());
    expect(right.faint()).toHaveLength(2);
    // Nothing tells which of the two the left editors are in.
    host.tabGroups.all = [compared(LEFT, RIGHT), compared(LEFT, OTHER)];
    fire('tabs', {});
    expect([left.faint(), left2.faint()]).toEqual([[], []]);
  });

  it('is dimmed no more on the side that is edited, wherever that is', async () => {
    await follow();
    // A quote at the top makes code of every comment below.
    await right.editor.document.type('`', [0, 0]);
    expect([right.faint(), right.told()]).toEqual([[], []]);
    // Its lines are others now, so that its cursor says nothing of the left side.
    expect([read(0, 0)[0], read(0, 4)[0], read(2, 0)[0]]).toEqual([
      ...[['2-2'], ['2-2'], []],
    ]);
    await right.editor.document.undo();
    await follow();
    expect(read(0, 0)[1]).toHaveLength(2);
  });

  it('is not dimmed on the right side while that has another text than was judged', async () => {
    // Changed while the comparison was opened, closed or on the disk: no event told of it.
    right = editorOf(RIGHT, undefined, `g();\n${TEXT}`);
    showOnly(right, left);
    await follow();
    expect([left.faint(), right.faint(), right.told()]).toEqual([
      ...[['2-2'], [], []],
    ]);
    right = editorOf(RIGHT);
    showOnly(right, left);
    await follow();
    expect(right.faint()).toHaveLength(2);
  });

  it('is dimmed although VS Code told of a change without one, as after a save', async () => {
    const following = follow();
    await right.editor.document.save();
    await following;
    expect(right.faint()).toHaveLength(2);
  });

  it('is forgotten when one of its documents is closed', async () => {
    await follow();
    await right.editor.document.close();
    expect([left.faint(), right.faint()]).toEqual([[], []]);
    // The file can be another one when the tab is opened again without its row.
    host.tabGroups.all = [];
    fire('tabs', {});
    host.tabGroups.all = [compared(LEFT, RIGHT)];
    showEditors([right.editor, left.editor]);
    fire('visibleEditors', []);
    expect([left.faint(), right.faint()]).toEqual([[], []]);
  });

  it('draws nothing for the documents of others, of which thousands can close at once', async () => {
    await follow();
    const drawn = [left, right].map(({ editor }) =>
      vi.spyOn(editor, 'setDecorations'),
    );
    const other = { isClosed: true, uri: OTHER };
    fire('closeDocument', other);
    fire('changeDocument', { contentChanges: [{}], document: other });
    expect(drawn.flatMap(({ mock }) => mock.calls)).toEqual([]);
    expect(right.faint()).toHaveLength(2);
  });

  it('ends its judgement when it is closed or opened again, and dims nothing by it', async () => {
    const signals: AbortSignal[] = [];
    const judge = (signal: AbortSignal) =>
      new Promise<CommentVerdict>((done) => {
        signals.push(signal);
        const ended = { kind: 'not-judged', why: 'unread' } as const;
        signal.addEventListener('abort', () => done(ended));
      });
    const first = dimming.follow(PAIR, judge);
    const second = dimming.follow(PAIR, judge);
    await first;
    expect(signals.map(({ aborted }) => aborted)).toEqual([true, false]);
    await left.editor.document.close();
    await second;
    await left.editor.document.open();
    const third = dimming.follow(PAIR, judge);
    dimming.dispose();
    await third;
    expect(signals.map(({ aborted }) => aborted)).toEqual([true, true, true]);
    expect([left.faint(), right.faint()]).toEqual([[], []]);
  });

  it('is not judged when another one took its place before it was open', async () => {
    host.tabGroups.all = [];
    const judge = vi.fn(async () => JUDGED);
    for (const { editor } of [left, right]) {
      workspace.textDocuments = [];
      showEditors([editor]);
      await dimming.follow(PAIR, judge);
    }
    expect(judge.mock.calls).toEqual([]);
  });

  it('is as usual at once when it is judged again and cannot be', async () => {
    await follow();
    expect(right.faint()).toHaveLength(2);
    await follow({ kind: 'not-judged', why: 'unread' });
    expect([left.faint(), right.faint()]).toEqual([[], []]);
    expect([left.told(), right.told()]).toEqual([[], []]);
  });

  it('stays as it is without a judgement, and where a document is not what was judged', async () => {
    await follow({ kind: 'not-judged', why: 'syntax' });
    await dimming.follow(PAIR, () => Promise.reject(new Error('no parser')));
    expect([left.faint(), right.faint()]).toEqual([[], []]);
    const short = editorOf(RIGHT, undefined, textOf(20));
    showEditors([short.editor]);
    await follow();
    expect(short.faint()).toEqual(['4-6']);
  });

  it('says nothing of empty lines alone, which are no comment', async () => {
    const shownWith = async (...empty: number[]) => {
      const spaced = editorOf(RIGHT, undefined, textOf(LINES, empty));
      showEditors([spaced.editor]);
      await follow();
      return [spaced.faint(), spaced.told()];
    };
    expect(await shownWith(4, 6, 20)).toEqual([['4-6'], ['4-4']]);
    expect(await shownWith(4, 5, 6)).toEqual([['20-20'], ['20-20']]);
  });

  it('is what the reviewer opens, judged by the file of the row', async () => {
    const judged: string[] = [];
    let text = TEXT;
    const { press, read, reviewer } = reviewSetup({
      comments: judgeOnly(async ({ root }, { path }) => {
        judged.push([root, path].join(' '));
        return JUDGED;
      }),
    });
    vi.spyOn(vscode.commands, 'executeCommand').mockImplementation(
      async (command, original, modified) => {
        if (command === 'vscode.diff') {
          const uris = [original, modified] as [Uri, Uri];
          // Its tab was closed for another row just now, which VS Code tells late.
          uris.forEach((uri) => fire('closeDocument', { uri }));
          host.tabGroups.all = [compared(...uris)];
          [left, right] = [
            editorOf(uris[0]),
            editorOf(uris[1], undefined, text),
          ];
          workspace.textDocuments = [];
          showEditors([right.editor, left.editor]);
          fire('visibleEditors', []);
        }
      },
    );
    await read();
    await press({ kind: 'open', of: '', path: 'a.txt' });
    await vi.waitFor(() => expect(right.faint()).toHaveLength(2));
    expect([judged, left.faint()]).toEqual([['/repo a.txt'], ['2-2']]);
    // Somebody changed the file while VS Code opened it.
    text = '';
    await press({ kind: 'open', of: '', path: 'a.txt' });
    await vi.waitFor(() => expect(left.faint()).toEqual(['2-2']));
    expect(right.faint()).toEqual([]);
    reviewer.dispose();
  });
});
