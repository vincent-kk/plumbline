// filid:contract AC-blame-view-status-text
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import type { BlameAnswer } from '@plumbline/tools/blame-engine';
import type { PullTrace } from '@plumbline/tools/pr-trace';
import { createBlameAlone } from './helpers/createBlameAlone';
import { commitText } from '../lib/status/commitText';
import {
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

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const NOW = 1_800_000_000;
const DAY = 86_400;
const HEAD = 'f'.repeat(40);
const LINES = 60;
const numberOf = (commit: string) => Number(commit.slice(-3).replace(/a/g, ''));
const idOf = (line: number) => String(line).padStart(40, 'a');
const PULL: PullTrace = {
  ...{ isStored: false, grade: 'confirmed' },
  pulls: [
    {
      ...{ number: 12, state: 'merged' },
      url: 'https://example.com/pull/12',
    },
  ],
};
/** Every two lines from another commit, but for the last ones, which are in none. */
const ANSWER: BlameAnswer = {
  ...{ source: 'git' },
  blame: {
    lineCount: LINES,
    groups: Array.from({ length: LINES / 2 }, (_, at) => ({
      commit: at === LINES / 2 - 1 ? '0'.repeat(40) : idOf(at),
      ...{ origLine: at * 2 + 1, finalLine: at * 2 + 1, count: 2 },
    })),
  },
};
/** As many lines as are blamed. */
const TEXT = 'x\n'.repeat(ANSWER.blame.lineCount);

describe('what the item of the status bar says', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    Object.assign(vscode.workspace, { workspaceFolders: [{}] });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    resetHost();
  });

  /** Lenses whose blame takes so long, over files that a test opens. */
  const setup = async (blameMs = 0, end: readonly string[] = []) => {
    const texts: string[] = [];
    const item: Partial<vscode.StatusBarItem> = {
      ...{ show: () => undefined, dispose: () => undefined },
      set text(next: string) {
        if (next !== texts.at(-1)) {
          texts.push(next);
        }
      },
    };
    vi.spyOn(vscode.window, 'createStatusBarItem').mockReturnValue(
      item as vscode.StatusBarItem,
    );
    const { change, deps } = fakeDependencies(HEAD);
    /** The commits at which the clone ends. */
    const cut = { now: end };
    const pulls = fakePullRequests();
    /** What git takes, and whether it fails. */
    const times = { blame: blameMs, message: 0, names: 0 };
    const state = { hasNames: true, isOneAuthor: false };
    const after = (ms: number) =>
      new Promise<void>((resolve) => setTimeout(resolve, ms));
    /** The commits that git was asked for more of than their names. */
    const read: string[] = [];
    const blame = createBlameAlone({
      ...{ ...deps, pullRequests: pulls.pullRequests },
      readCutCommits: async () => new Set(cut.now),
      engine: {
        ...deps.engine,
        blameFile: async () => {
          await after(times.blame);
          return { ok: true, value: ANSWER };
        },
      },
      history: {
        ...deps.history,
        readBody: async (_wt, commit) => {
          read.push(commit);
          await after(times.message);
          return { ok: true, value: 'Fix\n\nThe lean of the wall' };
        },
      },
      commits: {
        read: async (_wt, commits) => {
          await after(times.names);
          if (!state.hasNames) {
            const error = { kind: 'cancelled' } as const;
            return { ok: false, error };
          }
          const infoOf = (commit: string) => ({
            ...{
              authorName: state.isOneAuthor ? 'Ann' : `Ann ${numberOf(commit)}`,
            },
            ...{ authorMail: 'ann@example.invalid', summary: 'Fix' },
            authorTime: NOW - 3 * DAY,
          });
          const all = commits.map((one) => [one, infoOf(one)] as const);
          return { ok: true, value: new Map(all) };
        },
      },
    });
    const open = (name: string) => {
      const editor = new FakeEditor(new FakeDocument(`/repo/${name}`, TEXT));
      showEditors([editor]);
      fire('visibleEditors', [editor]);
      fire('activeEditor', editor);
      return editor;
    };
    const editor = open('first');
    await vi.advanceTimersByTimeAsync(blameMs + 200);
    return {
      ...{ editor, item, blame, open, pulls, read, state, texts, times },
      ...{ change, cut },
      move: (line: number) => {
        editor.selection = new vscode.Selection(line, 0, line, 0);
        fire('selection', { textEditor: editor });
      },
      /** The first icons in a row, without those that repeat the one before. */
      icons: () =>
        texts
          .map((text) => text.split(')')[0])
          .filter((icon, at, all) => icon !== all[at - 1]),
    };
  };

  it('is the author, the time and the pull request that brought the commit', () => {
    const info = {
      ...{ authorName: 'Ann Example', authorTime: NOW - 3 * DAY },
      ...{ authorMail: '', summary: '' },
    };
    const told = (name = info.authorName, trace?: PullTrace) =>
      commitText({ ...info, authorName: name }, trace, NOW);
    expect(told().text).toBe('Ann Example, 3 days ago');
    expect(told(undefined, PULL)).toEqual({
      text: 'Ann Example, 3 days ago · #12',
      spoken: 'Ann Example, 3 days ago, PR #12 merged',
    });
    // A pull request that is looked for is not told of.
    expect(
      told(undefined, { isStored: false, circumstance: 'looking-up' }).text,
    ).toBe('Ann Example, 3 days ago');
    expect(told('Maximiliana Longname-Smith')).toEqual({
      text: 'Maximiliana Longnam…, 3 days ago',
      spoken: 'Maximiliana Longname-Smith, 3 days ago',
    });
    expect(told('Maximiliana Longname-Smith (You)')).toEqual({
      text: 'You, 3 days ago',
      spoken: 'Maximiliana Longname-Smith (You), 3 days ago',
    });
    expect(told('$(bug) Ann').text).toBe('\\$(bug) Ann, 3 days ago');
  });

  it('is another one once the cursor rests, not while an arrow key is held', async () => {
    const { blame, move, texts } = await setup();
    expect(texts.at(-1)).toBe('$(git-commit) Ann 0, 3 days ago');
    const before = texts.length;
    for (let line = 1; line <= 40; line += 1) {
      move(line);
      await vi.advanceTimersByTimeAsync(90);
    }
    expect(texts).toHaveLength(before);
    await vi.advanceTimersByTimeAsync(200);
    expect(texts.slice(before)).toEqual(['$(git-commit) Ann 20, 3 days ago']);
    move(41);
    await vi.advanceTimersByTimeAsync(1000);
    expect(texts).toHaveLength(before + 1);
    blame.dispose();
  });

  it('stays until the next one is known, and is empty at no time', async () => {
    const { blame, move, open, texts, times } = await setup(700);
    const before = texts.length;
    times.names = 600;
    move(10);
    await vi.advanceTimersByTimeAsync(700);
    expect(texts).toHaveLength(before);
    await vi.advanceTimersByTimeAsync(100);
    expect(texts.slice(before)).toEqual(['$(git-commit) Ann 5, 3 days ago']);
    times.names = 0;
    open('second');
    await vi.advanceTimersByTimeAsync(690);
    expect(texts).toHaveLength(before + 1);
    await vi.advanceTimersByTimeAsync(100);
    expect(texts.slice(before + 1)).toEqual([
      '$(git-commit) Ann 0, 3 days ago',
    ]);
    blame.dispose();
  });

  it('tells of lines that no commit has, and of none', async () => {
    const { item, blame, move, texts } = await setup();
    move(LINES - 1);
    await vi.advanceTimersByTimeAsync(200);
    expect(texts.at(-1)).toBe('$(git-commit) Not committed yet');
    showEditors([]);
    fire('activeEditor', undefined);
    await vi.advanceTimersByTimeAsync(200);
    expect(texts.at(-1)).toBe('$(git-commit) Plumbline');
    expect(item.accessibilityInformation?.label).toBe('No blame for this line');
    blame.dispose();
  });

  it('has the number of the pull request as soon as it is found', async () => {
    const { blame, pulls, texts } = await setup();
    pulls.traces.set(idOf(0), PULL);
    pulls.changed(WORKTREE);
    await vi.advanceTimersByTimeAsync(0);
    expect(texts.at(-1)).toBe('$(git-commit) Ann 0, 3 days ago · #12');
    blame.dispose();
  });

  it('has no number at the end of a shallow clone, where the line can be older', async () => {
    const { blame, move, pulls, texts } = await setup(0, [idOf(0)]);
    pulls.traces.set(idOf(0), PULL);
    pulls.traces.set(idOf(5), PULL);
    pulls.changed(WORKTREE);
    await vi.advanceTimersByTimeAsync(200);
    expect(texts.at(-1)).toBe('$(git-commit) Ann 0, 3 days ago');
    // Others who follow the cursor are told of it too.
    expect(blame.cursor()?.standing).toMatchObject({ isCloneEnd: true });
    move(10);
    await vi.advanceTimersByTimeAsync(200);
    expect(texts.at(-1)).toBe('$(git-commit) Ann 5, 3 days ago · #12');
    expect(blame.cursor()?.standing).toMatchObject({ isCloneEnd: false });
    blame.dispose();
  });

  it('has the number of a line at the end of a clone once the deepened one was blamed', async () => {
    const { blame, change, cut, pulls, texts, times } = await setup(0, [
      idOf(0),
    ]);
    pulls.traces.set(idOf(0), PULL);
    times.blame = 2000;
    cut.now = [];
    change({ shallow: true });
    pulls.changed(WORKTREE);
    await vi.advanceTimersByTimeAsync(1000);
    expect(texts.at(-1)).toBe('$(git-commit) Ann 0, 3 days ago');
    await vi.advanceTimersByTimeAsync(2000);
    expect(texts.at(-1)).toBe('$(git-commit) Ann 0, 3 days ago · #12');
    blame.dispose();
  });

  it('has the card of the hover in its tooltip, read once the cursor rests', async () => {
    const { item, blame, move, pulls, read } = await setup();
    await vi.advanceTimersByTimeAsync(500);
    const before = read.length;
    for (let line = 1; line <= 40; line += 1) {
      move(line);
      await vi.advanceTimersByTimeAsync(200);
    }
    // The words of the line are there at once, without the card of another one.
    expect(read).toHaveLength(before);
    expect(item.tooltip).toBe('Ann 20, 3 days ago');
    await vi.advanceTimersByTimeAsync(500);
    expect(read.slice(before)).toEqual([idOf(20)]);
    const card = item.tooltip;
    expect(card).toMatchObject({
      value: expect.stringContaining('The lean of the wall'),
      isTrusted: { enabledCommands: expect.arrayContaining(['copy-id']) },
    });
    // An open tooltip closes when it gets another object.
    pulls.changed(WORKTREE);
    await vi.advanceTimersByTimeAsync(500);
    expect(item.tooltip).toBe(card);
    pulls.traces.set(idOf(20), PULL);
    pulls.changed(WORKTREE);
    await vi.advanceTimersByTimeAsync(500);
    expect(item.tooltip).toMatchObject({
      value: expect.stringContaining('#12'),
    });
    blame.dispose();
  });

  it('reads the card of a line no sooner, although a read of the line before still waited', async () => {
    const { blame, move, pulls, read } = await setup();
    move(10);
    await vi.advanceTimersByTimeAsync(1200);
    // This read is to come at 1,500 ms, and the late one of the same line comes before it.
    pulls.changed(WORKTREE);
    await vi.advanceTimersByTimeAsync(150);
    move(20);
    await vi.advanceTimersByTimeAsync(250);
    expect(read).not.toContain(idOf(10));
    await vi.advanceTimersByTimeAsync(100);
    expect(read).toContain(idOf(10));
    blame.dispose();
  });

  it('is never that of a line the cursor has left, nor is its card', async () => {
    const { item, blame, move, texts, times } = await setup();
    times.names = 600;
    move(8);
    await vi.advanceTimersByTimeAsync(200);
    times.names = 0;
    // The card is made before the text is known, and waits for it.
    await vi.advanceTimersByTimeAsync(300);
    expect(texts.at(-1)).toBe('$(git-commit) Ann 0, 3 days ago');
    expect(JSON.stringify(item.tooltip)).not.toContain(idOf(4));
    await vi.advanceTimersByTimeAsync(300);
    expect(JSON.stringify(item.tooltip)).toContain(idOf(4));
    times.names = 600;
    move(10);
    await vi.advanceTimersByTimeAsync(200);
    times.names = 0;
    move(20);
    await vi.advanceTimersByTimeAsync(1000);
    expect(texts.at(-1)).toBe('$(git-commit) Ann 10, 3 days ago');
    expect(texts.join()).not.toContain('Ann 5');
    times.names = 200;
    move(30);
    await vi.advanceTimersByTimeAsync(400);
    move(36);
    await vi.advanceTimersByTimeAsync(140);
    expect(item.tooltip).toBe('Ann 15, 3 days ago');
    blame.dispose();
  });

  it('has the card of its own line although both lines read the same, also with what comes late', async () => {
    const { item, blame, move, state, times } = await setup();
    const card = () => JSON.stringify(item.tooltip);
    state.isOneAuthor = true;
    move(10);
    await vi.advanceTimersByTimeAsync(1000);
    expect(card()).toContain(idOf(5));
    [times.names, times.message] = [400, 700];
    move(20);
    for (let ms = 0; ms < 3000; ms += 50) {
      await vi.advanceTimersByTimeAsync(50);
      // The text is about the line before for as long as its card is there.
      expect(ms < 550 || !card().includes(idOf(5))).toBe(true);
    }
    expect(card()).toContain(idOf(10));
    expect(card()).toContain('The lean of the wall');
    blame.dispose();
  });

  it('is empty rather than about another line for longer than a second', async () => {
    const { blame, move, open, state, texts, times } = await setup();
    state.hasNames = false;
    move(10);
    await vi.advanceTimersByTimeAsync(200);
    expect(texts.at(-1)).toBe('$(git-commit) Plumbline');
    state.hasNames = true;
    move(20);
    await vi.advanceTimersByTimeAsync(200);
    times.blame = 8000;
    open('slow');
    await vi.advanceTimersByTimeAsync(900);
    expect(texts.at(-1)).toBe('$(git-commit) Ann 10, 3 days ago');
    await vi.advanceTimersByTimeAsync(200);
    expect(texts.at(-1)).toBe('$(loading~spin) Plumbline');
    await vi.advanceTimersByTimeAsync(8000);
    expect(texts.at(-1)).toBe('$(git-commit) Ann 0, 3 days ago');
    blame.dispose();
  });

  it('is empty after a second also while the cursor goes on in a file whose blame is not there', async () => {
    const { blame, open, texts, times } = await setup();
    times.blame = 8000;
    const slow = open('slow');
    for (let line = 1; line <= 3; line += 1) {
      await vi.advanceTimersByTimeAsync(300);
      slow.selection = new vscode.Selection(line, 0, line, 0);
      fire('selection', { textEditor: slow });
    }
    expect(texts.at(-1)).toBe('$(git-commit) Ann 0, 3 days ago');
    await vi.advanceTimersByTimeAsync(150);
    expect(texts.at(-1)).toMatch(/ Plumbline$/);
    blame.dispose();
  });

  it('is empty after a second also when the blame comes while the cursor goes on', async () => {
    const { blame, open, texts, times } = await setup();
    times.blame = 500;
    const slow = open('slow');
    for (let line = 1; line <= 11; line += 1) {
      await vi.advanceTimersByTimeAsync(100);
      slow.selection = new vscode.Selection(line, 0, line, 0);
      fire('selection', { textEditor: slow });
    }
    expect(texts.at(-1)).toMatch(/ Plumbline$/);
    blame.dispose();
  });

  it('tells of the file the user was in last while the output is active', async () => {
    const { editor, blame, texts } = await setup();
    const right = new FakeEditor(new FakeDocument('/repo/right', TEXT), 12);
    const goTo = async (
      active: FakeEditor | undefined,
      shown: FakeEditor[],
    ) => {
      showEditors(shown);
      Object.assign(vscode.window, {
        ...{ activeTextEditor: active, visibleTextEditors: shown },
      });
      fire('visibleEditors', shown);
      fire('activeEditor', active);
      await vi.advanceTimersByTimeAsync(400);
    };
    await goTo(right, [editor, right]);
    await goTo(undefined, [editor, right]);
    expect(texts.at(-1)).toBe('$(git-commit) Ann 6, 3 days ago');
    // Its column is closed while the output stays active, which changes no active editor.
    Object.assign(vscode.window, { visibleTextEditors: [editor] });
    fire('visibleEditors', [editor]);
    await vi.advanceTimersByTimeAsync(400);
    expect(texts.at(-1)).toBe('$(git-commit) Ann 0, 3 days ago');
    blame.dispose();
  });

  it.each([
    // While the one before is still read, at the moment it was read, and shortly after, also
    // just before the icon stops.
    [1500, 1200],
    [1030, 1030],
    [1500, 1800],
    [1500, 1950],
  ])(
    'turns on through twenty files of %i ms, opened every %i ms',
    async (blameMs, everyMs) => {
      const { icons, blame, open } = await setup(blameMs);
      await vi.advanceTimersByTimeAsync(5000);
      const before = icons().length;
      for (let at = 0; at < 20; at += 1) {
        open(`file-${at}`);
        await vi.advanceTimersByTimeAsync(everyMs);
      }
      await vi.advanceTimersByTimeAsync(5000);
      expect(icons().slice(before)).toEqual(['$(loading~spin', '$(git-commit']);
      blame.dispose();
    },
  );

  it('counts a wait from the moment the file is looked at', async () => {
    const { icons, blame, open } = await setup(3000);
    await vi.advanceTimersByTimeAsync(5000);
    const before = icons().length;
    const slow = open('slow');
    await vi.advanceTimersByTimeAsync(900);
    const other = new FakeEditor(new FakeDocument('/repo/first', TEXT));
    fire('activeEditor', other);
    await vi.advanceTimersByTimeAsync(0);
    Object.assign(vscode.window, { activeTextEditor: other });
    fire('activeEditor', other);
    await vi.advanceTimersByTimeAsync(600);
    Object.assign(vscode.window, { activeTextEditor: slow });
    fire('activeEditor', slow);
    await vi.advanceTimersByTimeAsync(900);
    expect(icons()).toHaveLength(before);
    await vi.advanceTimersByTimeAsync(200);
    expect(icons().slice(before)).toEqual(['$(loading~spin']);
    blame.dispose();
  });
});
