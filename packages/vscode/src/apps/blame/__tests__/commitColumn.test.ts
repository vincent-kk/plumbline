// filid:contract AC-blame-view-commit-column
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import type {
  BlameAnswer,
  CommitInfo,
} from '@plumbline/core/tools/blame-engine';
import { fakePullRequests } from '#vscode/tools/pull-words/__tests__/helpers/fakePullRequests';
import {
  answerOf,
  fakeDependencies,
  WORKTREE,
} from '#vscode/__tests__/helpers/fakeDependencies';
import { FakeDocument } from '#vscode/__tests__/helpers/fakeDocument';
import { FakeEditor } from '#vscode/__tests__/helpers/fakeEditor';
import { resetHost, showEditors } from '#vscode/__tests__/helpers/fakeVscode';
import { createColumnTypes } from '../lib/commitColumn/createColumnTypes';
import { createCommitColumn } from '../lib/commitColumn/createCommitColumn';
import { decorationWindow } from '../lib/commitColumn/decorationWindow';
import { pictureDrop } from '../lib/commitColumn/pictureDrop';
import { pictureSide } from '../lib/commitColumn/pictureSide';
import type { DocumentRecord } from '../types/documentRecord';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const A = 'a'.repeat(40);
const B = 'b'.repeat(40);
const C = 'c'.repeat(40);
const ZERO = '0'.repeat(40);
const NOW = 1_800_000_000;
const DAY = 86_400;
const INFOS: Readonly<
  Record<string, Pick<CommitInfo, 'summary'> & { days: number }>
> = {
  [A]: { days: 400, summary: 'One' },
  [B]: { days: 335, summary: 'A summary that is wider than the column' },
  [C]: { days: 3, summary: '벽의 기울기를 아래쪽부터 다시 잰다' },
};
const infoOf = (commit: string): CommitInfo => ({
  authorName: 'Ann',
  authorMail: '',
  authorTime: NOW - (INFOS[commit]?.days ?? 0) * DAY,
  summary: INFOS[commit]?.summary ?? '',
});
const SVG = (name: string) =>
  `data:image/svg+xml;base64,${btoa(`<svg id="${name}"></svg>`)}`;
const FIGURE = SVG('figure');
const span = (start: number, end: number) => ({ start, end });

/** Lines 1-3 of A in two groups, 4 of B, 5 of C, 6-7 not committed, and the empty line that git does not count. */
const TABLE = {
  lineCount: 7,
  groups: [
    { commit: A, origLine: 1, finalLine: 1, count: 2 },
    { commit: A, origLine: 9, finalLine: 3, count: 1 },
    { commit: B, origLine: 1, finalLine: 4, count: 1 },
    { commit: C, origLine: 1, finalLine: 5, count: 1 },
    { commit: ZERO, origLine: 6, finalLine: 6, count: 2 },
  ],
};
const TEXT = 'one\n\n  three\nfour\nfive\nsix\nseven\n';

type Options = vscode.DecorationRenderOptions;
const optionsOf = (type: unknown) => (type as { options: Options }).options;
const typeOf = ({ type }: { type: unknown }) =>
  type as { isDisposed?: boolean };

/** What stands in an editor now, by the options of each kind of decoration. */
const drawnIn = ({ drawn }: FakeEditor) => {
  const last = new Map(
    drawn
      .filter(({ type }) => !(type as { isDisposed?: boolean }).isDisposed)
      .map(({ ranges, type }) => [type, ranges]),
  );
  return [...last].map(([type, ranges]) => ({
    options: optionsOf(type),
    cells: (ranges as (vscode.Range | vscode.DecorationOptions)[]).map(
      (one) => ({
        at: 'range' in one ? one.range.start : one.start,
        own: 'range' in one ? one.renderOptions : undefined,
      }),
    ),
  }));
};
/** The width of a cell with the space behind it, in letters. */
const widthOf = ({
  margin,
  width,
}: vscode.ThemableDecorationAttachmentRenderOptions = {}) =>
  [width, ...(margin?.split(' ') ?? [])].reduce(
    (sum, one) => sum + Number.parseFloat(one ?? '0'),
    0,
  );
/** What each line has left of its code: the cells that tell of a commit, how wide everything there is, and whether a rule is above it. */
const rowsIn = (editor: FakeEditor) => {
  const rows = new Map<
    number,
    { cells: string[]; width: number; hasRule?: true }
  >();
  for (const { cells, options } of drawnIn(editor)) {
    for (const { at, own } of cells) {
      expect(at.character).toBe(0);
      const row = rows.get(at.line) ?? { cells: [], width: 0 };
      rows.set(at.line, row);
      const cell = { ...options.before, ...own?.before };
      if (options.isWholeLine) {
        row.hasRule = true;
      } else {
        // Without a content VS Code draws no cell, and its room is gone.
        expect(cell.contentText ?? cell.contentIconPath).toBeTruthy();
        if (options.before?.contentText === undefined) {
          const image = (cell.contentIconPath ?? '').toString().split(',')[1];
          row.cells.push(image ? atob(image) : (cell.contentText ?? '').trim());
        }
        row.width += widthOf(options.before);
      }
    }
  }
  return [...rows]
    .sort(([a], [b]) => a - b)
    .map(([line, row]) => ({ line, ...row }));
};
const drawing = (name: string, side = 12) =>
  `<svg width="${side}" height="${side}" id="${name}"></svg>`;

/** An editor of a file with a blame, and the column over it. */
const setUp = (
  answer: BlameAnswer | undefined = { ...answerOf(A, 7), blame: TABLE },
  text = TEXT,
) => {
  const { deps } = fakeDependencies(A);
  const pulls = fakePullRequests();
  [A, B, C].forEach((commit) => pulls.pictures.set(commit, FIGURE));
  const document = new FakeDocument('/repo/a.txt', text);
  const editor = new FakeEditor(document);
  showEditors([editor]);
  const uri = document.uri.toString();
  const record: DocumentRecord = {
    ...{ generation: 1, shownAt: 0, ...(answer && { answer }) },
    file: { worktree: WORKTREE, path: new Uint8Array() },
  };
  const now = {
    ...{ isShown: true, isRead: true, showAuthorPicture: true },
    titleWidth: 28,
    /** What every commit has for its title, in place of its own. */
    summary: undefined as string | undefined,
    wait: Promise.resolve(),
    seconds: NOW,
  };
  const read = vi.fn(async (_: unknown, commits: readonly string[]) => {
    await now.wait;
    return now.isRead
      ? {
          ok: true,
          value: new Map(
            commits.map((one) => {
              const info = infoOf(one);
              return [one, { ...info, summary: now.summary ?? info.summary }];
            }),
          ),
        }
      : { ok: false, error: { kind: 'killed', signal: 'SIGKILL' } };
  });
  const column = createCommitColumn(
    {
      ...{
        ...deps,
        nowSeconds: () => now.seconds,
        pullRequests: pulls.pullRequests,
      },
      commits: { read } as unknown as typeof deps.commits,
      hoverSettings: () => now,
      fileBlameTitleWidth: () => now.titleWidth,
    },
    new Map([[uri, record]]),
    () => now.isShown,
  );
  return {
    ...{ column, document, editor, now, pulls, read, record },
    /** Draws, and gives how many calls that took. */
    draw: async () => {
      const before = editor.drawn.length;
      await column.render(editor);
      return editor.drawn.length - before;
    },
    rows: () => rowsIn(editor),
  };
};

describe('the column of commits', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    resetHost();
  });

  it('tells the age, the author and the title at the first line of each run of a commit', async () => {
    const { column, draw, rows } = setUp();
    await draw();
    expect(rows().map(({ cells }) => cells)).toEqual([
      ['1 year ago', drawing('figure'), 'One'],
      [],
      // Another group, but the same commit goes on.
      [],
      ['11 months ago', drawing('figure'), 'A summary that is wider tha…'],
      // Wide letters take two columns each.
      ['3 days ago', drawing('figure'), '벽의 기울기를 아래쪽부터 다…'],
      ['', '', 'Not committed yet'],
      [],
      [],
    ]);
    column.dispose();
  });

  it('is as wide at every line, and has a rule above each line where the commit changes', async () => {
    const { column, draw, rows } = setUp();
    await draw();
    expect(rows().map(({ width }) => width)).toEqual(Array(8).fill(47));
    const ruled = rows().filter(({ hasRule }) => hasRule);
    expect(ruled.map(({ line }) => line)).toEqual([3, 4, 5]);
    column.dispose();
  });

  it.each([true, false])(
    'has cells that take no room by themselves, so that one can go without the others (pictures: %s)',
    (hasPictures) => {
      const { picture, room, title, when } = createColumnTypes(hasPictures, 28);
      const widths = [when, picture, title].flatMap((type) =>
        type === undefined ? [] : [widthOf(optionsOf(type).before)],
      );
      expect(widths).toEqual(hasPictures ? [0, 0, 0] : [0, 0]);
      expect(widthOf(optionsOf(room).before)).toBe(hasPictures ? 47 : 44);
    },
  );

  it.each([
    ['ninth and tenth', 8],
    ['ninety-ninth and hundredth', 98],
    ['first', 1],
  ])(
    'has its cells in their order when the %s type is among them',
    (_, first) => {
      // VS Code orders "…9" behind "…10", as texts.
      let next = first;
      vi.spyOn(
        vscode.window,
        'createTextEditorDecorationType',
      ).mockImplementation(() => ({
        key: `TextEditorDecorationType${next++}`,
        dispose: () => undefined,
      }));
      const { picture, title, when } = createColumnTypes(true, 28);
      const keys = [when, picture, title].map((type) => type?.key ?? '');
      expect(keys).toEqual(keys.toSorted());
    },
  );

  it('tells of the lines in sight and 100 around them, and again before their end is in sight', async () => {
    const { column, draw, editor, read, record, rows } = setUp(
      answerOf(A, 1000),
      'x\n'.repeat(1000),
    );
    const look = (start: number, end: number) => {
      editor.visibleRanges = [new vscode.Range(start, 0, end, 0)];
      return draw();
    };
    expect(await look(500, 520)).toBeGreaterThan(0);
    // The commit began further up, so nothing tells of it here.
    expect(rows().every(({ cells }) => cells.length === 0)).toBe(true);
    expect(record.commitColumn).toEqual({
      lines: [span(400, 620)],
      commits: 0,
    });
    const asked = read.mock.calls.length;
    expect([await look(550, 570), await look(450, 470)]).toEqual([0, 0]);
    expect(read).toHaveBeenCalledTimes(asked);
    expect(await look(551, 571)).toBeGreaterThan(0);
    expect(record.commitColumn?.lines).toEqual([span(451, 671)]);
    expect(await look(0, 20)).toBeGreaterThan(0);
    expect(rows()[0]?.cells).toHaveLength(3);
    expect(await look(0, 20)).toBe(0);
    column.dispose();
  });

  describe('the place that it has', () => {
    const LINES = 1000;
    const setUpLong = () => {
      const all = setUp(answerOf(A, LINES), 'x\n'.repeat(LINES));
      /** How many places were passed since the last question, to the editor or another one. */
      let seen = 0;
      const placed = (editor = all.editor, from = seen) => {
        const calls = editor.drawn
          .slice(from)
          .filter(
            ({ type }) => optionsOf(type).before?.contentText !== undefined,
          );
        seen = editor.drawn.length;
        return calls.map(({ ranges }) => ranges.length);
      };
      return { ...all, placed };
    };

    it('is at every line of the file, the last one among them, and is passed once', async () => {
      const { column, draw, editor, placed, rows } = setUpLong();
      await draw();
      // VS Code keeps lines at its top from anywhere in the file, and draws them once.
      expect(placed()).toEqual([LINES + 1]);
      expect(rows()).toHaveLength(LINES + 1);
      expect(rows().every(({ width }) => width === 47)).toBe(true);
      editor.visibleRanges = [new vscode.Range(700, 0, 720, 0)];
      expect(await draw()).toBeGreaterThan(0);
      expect(placed()).toEqual([]);
      column.dispose();
    });

    it('comes to new lines and goes with old ones at once, but is not passed again for a letter', async () => {
      const { column, document, draw, placed } = setUpLong();
      await draw();
      placed();
      await document.type('y', [500, 0]);
      await draw();
      expect(placed()).toEqual([]);
      const edits = [
        [() => document.type('\n', [10, 1]), LINES + 2],
        [() => document.undo(), LINES + 1],
        [() => document.type('', [3, 0], [5, 0]), LINES - 1],
        // As many lines as before, but others: VS Code has moved the places of the old ones together.
        [() => document.type('a\nb', [7, 0], [8, 1]), LINES - 1],
        [() => document.type('c\r\n', [2, 0]), LINES],
      ] as const;
      for (const [edit, lines] of edits) {
        await edit();
        expect(placed()).toEqual([lines]);
      }
      column.dispose();
    });

    it('follows the text in each editor of a file, and not in one without the column', async () => {
      const { column, document, draw, editor, now, placed } = setUpLong();
      const other = new FakeEditor(document);
      showEditors([editor, other]);
      await draw();
      await document.type('\n', [0, 0]);
      expect(other.drawn).toEqual([]);
      await column.render(other);
      placed();
      const from = other.drawn.length;
      await document.type('\n', [0, 0]);
      expect(placed()).toEqual([LINES + 3]);
      expect(placed(other, from)).toEqual([LINES + 3]);
      now.isShown = false;
      await column.render(other);
      await document.type('\n', [0, 0]);
      expect(placed(other, from + 1)).not.toContain(LINES + 4);
      column.dispose();
      const drawn = editor.drawn.length;
      await document.type('\n', [0, 0]);
      expect(editor.drawn).toHaveLength(drawn);
    });

    it('leaves nothing behind in the lines at the top once no editor has it', async () => {
      const { column, document, draw, editor, now } = setUpLong();
      const other = new FakeEditor(document);
      showEditors([editor, other]);
      await draw();
      await column.render(other);
      const isThere = () =>
        editor.drawn.some(
          ({ type }) => !(type as { isDisposed?: boolean }).isDisposed,
        );
      now.isShown = false;
      await column.render(other);
      expect(isThere()).toBe(true);
      await draw();
      expect(isThere()).toBe(false);
      now.isShown = true;
      await draw();
      expect(isThere()).toBe(true);
      column.dispose();
    });

    it('is there before the names of the commits are read', async () => {
      const { column, editor, now, placed } = setUpLong();
      let come: () => void = () => undefined;
      now.wait = new Promise((done) => (come = done));
      const drawing = column.render(editor);
      expect(placed()).toEqual([LINES + 1]);
      come();
      await drawing;
      column.dispose();
    });
  });

  it('tells the age anew when it is drawn a minute later, and not before', async () => {
    const { column, draw, now, rows } = setUp();
    now.seconds = NOW - 400 * DAY;
    await draw();
    expect(rows()[0]?.cells[0]).toBe('just now');
    now.seconds += 60;
    expect(await draw()).toBe(0);
    now.seconds += 3600;
    expect(await draw()).toBeGreaterThan(0);
    expect(rows()[0]?.cells[0]).toBe('1 hour ago');
    column.dispose();
  });

  it('is passed again over another table and an edited text', async () => {
    const { column, document, draw, record, rows } = setUp();
    await draw();
    expect(await draw()).toBe(0);
    await document.type('!', [0, 3]);
    expect(await draw()).toBeGreaterThan(0);
    record.answer = answerOf(B, 7);
    expect(await draw()).toBeGreaterThan(0);
    expect(rows()[0]?.cells[0]).toBe('11 months ago');
    column.dispose();
  });

  it('is that of the last place while the names for another one still come', async () => {
    const { column, editor, now, record } = setUp(
      answerOf(A, 1000),
      'x\n'.repeat(1000),
    );
    let come: () => void = () => undefined;
    now.wait = new Promise((done) => (come = done));
    const first = column.render(editor);
    now.wait = Promise.resolve();
    editor.visibleRanges = [new vscode.Range(900, 0, 910, 0)];
    await column.render(editor);
    come();
    await first;
    expect(record.commitColumn?.lines).toEqual([span(800, 1000)]);
    column.dispose();
  });

  it('draws nothing with cells that have gone while the names still come', async () => {
    const { column, document, editor, now } = setUp();
    let come: () => void = () => undefined;
    now.wait = new Promise((done) => (come = done));
    const first = column.render(editor);
    const drawn = editor.drawn.length;
    now.wait = Promise.resolve();
    now.showAuthorPicture = false;
    await column.render(new FakeEditor(document));
    come();
    await first;
    expect(editor.drawn).toHaveLength(drawn);
    column.dispose();
  });

  it('leaves empty what could not be read, and tells it once it can', async () => {
    const { column, draw, now, rows } = setUp();
    now.isRead = false;
    await draw();
    expect(rows()[0]).toMatchObject({
      cells: ['', drawing('figure'), ''],
      width: 47,
    });
    now.isRead = true;
    await draw();
    expect(rows()[0]?.cells[2]).toBe('One');
    column.dispose();
  });

  it('comes with the lines that a slow blame has reached, and the others have its place', async () => {
    const { column, draw, record, rows } = setUp();
    record.answer = undefined;
    expect(await draw()).toBe(0);
    record.arrived = [{ commit: B, origLine: 3, finalLine: 3, count: 2 }];
    record.arrivedLineCount = 7;
    await draw();
    expect(
      rows().flatMap(({ cells, line }) => (cells[0] ? [line, cells[0]] : [])),
    ).toEqual([2, '11 months ago']);
    expect(rows().every(({ width }) => width === 47)).toBe(true);
    column.dispose();
  });

  it('keeps its place while a blame of unsaved text is on its way, so that the code stays where it is', async () => {
    const { column, draw, now, record, rows } = setUp();
    await draw();
    record.answer = undefined;
    record.unsavedText = 'awaited';
    await draw();
    expect(rows()).toHaveLength(8);
    expect(
      rows().every(({ cells, width }) => cells.length === 0 && width === 47),
    ).toBe(true);
    now.isShown = false;
    await draw();
    expect(rows()).toEqual([]);
    expect(record.commitColumn).toBeUndefined();
    expect(await draw()).toBe(0);
    column.dispose();
  });

  it('has a picture once it is known, and asks nobody for one', async () => {
    const { column, draw, editor, pulls, rows } = setUp();
    await draw();
    const pictures = () =>
      rows()
        .map(({ cells }) => cells[1])
        .filter(Boolean);
    const settle = () => new Promise((done) => setTimeout(done));
    pulls.pictures.set(B, SVG('ann'));
    pulls.changed({ ...WORKTREE, gitDir: '/other/.git' });
    await settle();
    expect(pictures()).toEqual(Array(3).fill(drawing('figure')));
    pulls.changed(WORKTREE);
    await settle();
    expect(pictures()).toEqual([
      ...[drawing('figure'), drawing('ann'), drawing('figure')],
    ]);
    const drawn = editor.drawn.length;
    pulls.changed(WORKTREE);
    await settle();
    expect(editor.drawn).toHaveLength(drawn);
    expect(pulls.calls).toEqual([]);
    column.dispose();
  });

  it('has no place for pictures when the user wants none', async () => {
    const { column, draw, now, rows } = setUp();
    await draw();
    now.showAuthorPicture = false;
    await draw();
    expect(rows()[0]).toMatchObject({
      cells: ['1 year ago', 'One'],
      width: 44,
    });
    expect(new Set(rows().map(({ width }) => width))).toEqual(new Set([44]));
    now.showAuthorPicture = true;
    await draw();
    expect(rows()[0]?.cells).toHaveLength(3);
    column.dispose();
  });

  it('is as wide as the user wants its titles, at once in every editor, and leaves nothing of another width', async () => {
    const { column, document, draw, editor, now, rows } = setUp();
    const other = new FakeEditor(document);
    showEditors([editor, other]);
    await draw();
    await column.render(other);
    const before = new Set([...editor.drawn, ...other.drawn].map(typeOf));
    now.titleWidth = 40;
    await draw();
    await column.render(other);
    for (const shown of [rows(), rowsIn(other)]) {
      expect(shown.map(({ width }) => width)).toEqual(Array(8).fill(59));
      expect(shown[3]?.cells[2]).toBe(
        'A summary that is wider than the column',
      );
    }
    expect([...before].every(({ isDisposed }) => isDisposed)).toBe(true);
    expect(await draw()).toBe(0);
    column.dispose();
  });

  it('keeps the number of a pull request at the end of a title that it cuts', async () => {
    const { column, draw, now, rows } = setUp();
    now.titleWidth = 20;
    now.summary = 'A summary that is wider (#18)';
    await draw();
    expect(rows()[3]?.cells[2]).toBe('A summary tha… (#18)');
    column.dispose();
  });

  it.each([
    ['usual lines', { size: 12, line: 18 }, 12, 2],
    ['large letters', { size: 16, line: 24 }, 16, 2],
    ['lines without a space between them', { size: 12, line: 14 }, 10, 1],
    ['high lines', { size: 12, line: 34 }, 12, 2],
    ['very small letters', { size: 6, line: 8 }, 5, 0],
  ])(
    'has pictures beside the middle of the letters that push no code down in %s',
    (_, letters, side, drop) => {
      expect(pictureSide(letters)).toBe(side);
      expect(pictureDrop(letters, side)).toBe(drop);
    },
  );

  it('lets its pictures down by the size of the letters', async () => {
    const { column, draw, editor } = setUp();
    await draw();
    const styles = drawnIn(editor).flatMap(({ cells }) =>
      cells.flatMap(({ own }) => own?.before?.textDecoration ?? []),
    );
    expect(new Set(styles)).toEqual(new Set(['none; vertical-align: -2px']));
    column.dispose();
  });

  it('is in the visible ranges widened by a margin, merged and kept in the file', () => {
    expect(decorationWindow([span(10, 20)], 100, 5)).toEqual([span(5, 25)]);
    expect(
      decorationWindow([span(40, 45), span(0, 3), span(6, 8)], 46, 2),
    ).toEqual([span(0, 10), span(38, 45)]);
    expect(decorationWindow([], 50, 2)).toEqual([]);
  });
});
