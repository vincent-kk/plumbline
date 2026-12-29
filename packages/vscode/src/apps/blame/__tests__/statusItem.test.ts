// filid:contract AC-blame-view-buttons
import * as fs from 'node:fs';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import type { BlameError } from '@plumbline/core/tools/blame-engine';
import {
  CAN_SHOW_COMMITS_CONTEXT_KEY,
  SHOWS_COMMITS_CONTEXT_KEY,
} from '../constants/contextKeys';
import { PRESENTATION } from '../constants/presentation';
import { createBlameAlone } from './helpers/createBlameAlone';
import type { FileBlameStyle } from '../constants/fileBlame';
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
/** The item before anything is known, and at a line of the only commit. */
/** The name stands where there is nothing to tell of a line. */
const EMPTY = '$(git-commit) Plumbline';
const LINE = '$(git-commit) Ann, just now';
const OFFERED = [
  ...['$(git-commit) Branch Graph', '$(git-pull-request) Pull Request Review'],
  ...['$(inspect) Commit Details', '$(sparkle) Commit Messages'],
  '$(flame) Blame Heatmap',
];

describe('the item of the status bar', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    Object.assign(vscode.workspace, { workspaceFolders: [{}] });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    Object.assign(vscode.workspace, { workspaceFolders: undefined });
    resetHost();
  });

  /** Lenses over two files in three editors, and all that the item and its list were told. */
  const setup = async (isAnswered = true, error?: BlameError) => {
    const asked: string[] = [];
    const fail = async (_wt: unknown, path: Uint8Array) => {
      asked.push(Buffer.from(path).toString());
      return { ok: false, error: error ?? { kind: 'not-blameable' } } as const;
    };
    /** Every text the item had, without those that repeat the one before. */
    const texts: string[] = [];
    let isShown = false;
    const item: Partial<vscode.StatusBarItem> = {
      show: () => void (isShown = true),
      hide: () => void (isShown = false),
      dispose: () => undefined,
      set text(next: string) {
        if (next !== texts.at(-1)) {
          texts.push(next);
        }
      },
    };
    const make = vi
      .spyOn(vscode.window, 'createStatusBarItem')
      .mockReturnValue(item as vscode.StatusBarItem);
    const context = new Map<string, unknown>();
    const ran: unknown[][] = [];
    vi.spyOn(vscode.commands, 'executeCommand').mockImplementation(
      async (...all) => {
        ran.push(all);
        context.set(String(all[1]), all[2]);
      },
    );
    let choice = '';
    let offered: readonly vscode.QuickPickItem[] = [];
    let options: vscode.QuickPickOptions | undefined;
    let whileOpen = () => undefined as void;
    vi.spyOn(vscode.window, 'showQuickPick').mockImplementation(
      async (given: unknown, how?: vscode.QuickPickOptions) => {
        offered = (await given) as readonly vscode.QuickPickItem[];
        options = how;
        whileOpen();
        return offered.find(({ label }) => label.endsWith(choice));
      },
    );
    const { calls, deps } = fakeDependencies(M);
    let style: FileBlameStyle = 'bands';
    const [a, b] = ['a', 'b'].map(
      (name) => new FakeDocument(`/repo/${name}.txt`, 'one\ntwo\n'),
    );
    const editors = [a, a, b].flatMap((one) =>
      one === undefined ? [] : [new FakeEditor(one)],
    );
    showEditors(editors);
    /** Changes the setting, of which VS Code tells. */
    const setStyle = (next: FileBlameStyle) => {
      style = next;
      blame.redraw();
    };
    const blame = createBlameAlone({
      ...{ ...deps, fileBlameStyle: () => style },
      keepFileBlameStyle: (next) => setStyle(next),
      engine: {
        ...deps.engine,
        ...(error && { blameFile: fail, fetchAndBlame: fail }),
      },
    });
    await vi.advanceTimersByTimeAsync(0);
    const answer = async () => {
      calls.forEach((call) => call.answer(answerOf(M, 2)));
      await vi.advanceTimersByTimeAsync(0);
    };
    if (isAnswered) {
      await answer();
    }
    /** Whether each document has bands and the column of commits, and how many texts at the ends of its lines. */
    const rows = async () => {
      await vi.advanceTimersByTimeAsync(0);
      return blame
        .snapshot()
        .documents.map(({ commitColumn, decorations, fileBlame }) => ({
          hasBands: fileBlame !== undefined,
          hasColumn: commitColumn !== undefined,
          texts: decorations,
        }));
    };
    return {
      ...{ answer, calls, context, editors, item, blame, make, ran, texts },
      isShown: () => isShown,
      asked,
      /** Opens the list and chooses the entry that ends with this; nothing by default. */
      choose: async (
        label = 'nothing',
        meanwhile = () => undefined as void,
      ) => {
        [choice, whileOpen] = [label, meanwhile];
        await blame.showMenu();
        return { labels: offered.map((one) => one.label), offered, options };
      },
      rows,
      hasBands: async () => (await rows()).map((one) => one.hasBands),
      setStyle,
      activate: (editor: FakeEditor | undefined) => {
        Object.assign(vscode.window, { activeTextEditor: editor });
        fire('activeEditor', editor);
      },
    };
  };

  it('stays as it is through changes of the file, of whole-file blame and short waits', async () => {
    const all = await setup(false);
    await vi.advanceTimersByTimeAsync(900);
    // A wait that may end at once is told nowhere.
    expect(all.item.accessibilityInformation?.label).toBe('Plumbline');
    expect(all.item.tooltip).not.toContain('running');
    await all.answer();
    await all.choose('Heatmap');
    all.blame.toggleCommits();
    [all.editors[2], undefined, all.editors[0]].forEach(all.activate);
    await all.choose('Heatmap');
    await vi.advanceTimersByTimeAsync(5000);
    expect(all.texts).toEqual([EMPTY, LINE]);
    expect(all.item.accessibilityInformation?.label).toBe('Ann, just now');
    all.blame.dispose();
  });

  it.each([['Branch Graph'], ['Heatmap'], ['nothing']])(
    'gives the focus back to the editor when the list ends with %s',
    async (label) => {
      const { blame, choose, ran } = await setup();
      let before = 0;
      await choose(label, () => void (before = ran.length));
      expect(ran.slice(before)[0]).toEqual([
        'workbench.action.focusActiveEditorGroup',
      ]);
      blame.dispose();
    },
  );

  it('turns once a wait is long, and says so, until it ends', async () => {
    const { answer, item, blame, texts } = await setup(false);
    await vi.advanceTimersByTimeAsync(1100);
    expect(texts).toEqual([EMPTY, '$(loading~spin) Plumbline']);
    const label = 'Plumbline, Loading blame';
    expect(item.accessibilityInformation).toEqual({ label });
    expect(item.tooltip).toContain('still running');
    await answer();
    // It turns on for half a second, but says at once what is so.
    expect(texts.at(-1)).toBe('$(loading~spin) Ann, just now');
    expect(item.accessibilityInformation?.label).toBe('Ann, just now');
    await vi.advanceTimersByTimeAsync(498);
    expect(texts.at(-1)).toBe('$(loading~spin) Ann, just now');
    await vi.advanceTimersByTimeAsync(2);
    expect(texts.at(-1)).toBe(LINE);
    blame.dispose();
  });

  it.each([
    ['dubious-ownership', 'Repository ownership mismatch', 'Check again'],
    ['deferred-partial-clone', 'Blame deferred', 'Fetch and blame'],
  ] as const)(
    'warns of %s, with what to do first',
    async (kind, text, does) => {
      const all = await setup(false, { kind });
      const { asked, choose, item, blame, hasBands, texts } = all;
      await vi.advanceTimersByTimeAsync(200);
      expect(texts.at(-1)).toBe('$(warning) Plumbline');
      const label = `No blame for this line, ${text}`;
      expect(item.accessibilityInformation).toEqual({ label });
      const { labels, offered } = await choose('Heatmap');
      expect(labels[0]).toMatch(new RegExp(`^\\$\\([\\w-]+\\) ${text}$`));
      expect(offered[0]?.description).toContain(does);
      expect(offered[0]?.detail).toBeTruthy();
      expect(labels.slice(-5)).toEqual(OFFERED);
      expect(offered.at(-1)?.detail).toBe(`$(blank) Not possible now: ${text}`);
      expect(await hasBands()).toEqual([false, false]);
      // The first entry does what it says: the blame is asked for again.
      const before = asked.length;
      await choose(text);
      await vi.advanceTimersByTimeAsync(0);
      expect(asked.length).toBeGreaterThan(before);
      blame.dispose();
    },
  );

  it('tells of ignored revisions without a warning, and of a wrong ignore file with one', async () => {
    const { calls, choose, item, blame, ran, texts } = await setup(false);
    const told = answerOf(M, 2);
    calls.forEach((call) => call.answer({ ...told, ignoreFile: 'applied' }));
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(200);
    expect(texts.at(-1)).toBe(LINE);
    expect(item.tooltip).toContain('Ignoring revisions');
    const { labels, options } = await choose();
    expect(labels).toEqual(OFFERED);
    expect(options?.placeHolder).toContain('Ignoring revisions');
    blame.refreshAll();
    await vi.advanceTimersByTimeAsync(0);
    calls
      .slice(-2)
      .forEach((call) => call.answer({ ...told, ignoreFile: 'invalid' }));
    await vi.advanceTimersByTimeAsync(0);
    expect(texts.at(-1)).toBe('$(warning) Ann, just now');
    await choose('Ignore file invalid');
    expect(ran.at(-1)).toEqual([
      'workbench.action.openSettings',
      'plumbline.blame.useIgnoreRevsFile',
    ]);
    blame.dispose();
  });

  it('marks whole-file blame that is on, and turns it off again', async () => {
    const { choose, blame, hasBands } = await setup();
    expect((await choose('Heatmap')).labels).toEqual(OFFERED);
    expect(await hasBands()).toEqual([true, true]);
    const on = await choose('Heatmap');
    // Its own icon stays, so that its place is never empty.
    expect(on.labels).toEqual(OFFERED);
    expect(on.offered.at(-1)?.description).toBe('on');
    expect(await hasBands()).toEqual([false, false]);
    expect((await choose()).labels).toEqual(OFFERED);
    blame.dispose();
  });

  it('says why an entry cannot be had, and does nothing for it', async () => {
    const { activate, choose, context, blame, hasBands } = await setup();
    activate(new FakeEditor(new FakeDocument('/elsewhere/c.txt', '')));
    const { labels, offered } = await choose('Heatmap');
    expect(labels).toEqual(OFFERED);
    expect(offered.at(-1)?.detail).toMatch(/^\$\(blank\) Open a file of/);
    expect(await hasBands()).toEqual([false, false]);
    // Nor is it remembered for later.
    expect(context.get(CAN_SHOW_COMMITS_CONTEXT_KEY)).toBe(false);
    blame.dispose();
  });

  it.each([
    ['Branch Graph', 'graph'],
    ['Pull Request Review', 'review'],
    ['Commit Details', 'commitDetails'],
  ])('goes to %s from anywhere, also without a file', async (label, id) => {
    const { activate, choose, blame, ran } = await setup();
    await choose(label);
    expect(ran.at(-1)).toEqual([id]);
    ran.length = 0;
    activate(undefined);
    showEditors([]);
    await choose(label);
    expect(ran.filter(([one]) => one === id)).toEqual([[id]]);
    blame.dispose();
  });

  it('fetches for the file its list was opened for, also beside the output', async () => {
    const all = await setup(false, { kind: 'deferred-partial-clone' });
    const { activate, asked, choose, editors, blame } = all;
    activate(undefined);
    await choose('Blame deferred', () => activate(editors[2]));
    await vi.advanceTimersByTimeAsync(0);
    expect(asked.slice(2)).toEqual(['a.txt']);
    blame.dispose();
  });

  it('forgets what would help a file that was closed meanwhile', async () => {
    const all = await setup(false, { kind: 'dubious-ownership' });
    const { asked, blame, choose, editors } = all;
    asked.length = 0;
    await choose('Repository ownership mismatch', () => {
      void editors[0]?.document.close();
    });
    await vi.advanceTimersByTimeAsync(0);
    expect(asked).toEqual([]);
    blame.dispose();
  });

  it('is there with a folder only, in one place and with a name to hide it by', async () => {
    const { isShown, item, blame, make } = await setup();
    // The first on the right: whatever its text, it pushes no other item.
    const place = [vscode.StatusBarAlignment.Right, Number.MAX_SAFE_INTEGER];
    expect(make.mock.calls).toEqual([['plumbline', ...place]]);
    expect(item).toMatchObject({ name: 'Plumbline', command: 'menu' });
    expect(isShown()).toBe(true);
    Object.assign(vscode.workspace, { workspaceFolders: [] });
    fire('workspaceFolders', undefined);
    expect(isShown()).toBe(false);
    blame.dispose();
  });

  it('shows the column of commits as the setting says, which the command changes', async () => {
    const { blame, editors, rows, setStyle } = await setup();
    const usual = { hasBands: false, hasColumn: false, texts: 1 };
    const bands = { ...usual, hasBands: true };
    const all = { hasBands: true, hasColumn: true, texts: 0 };
    expect(await rows()).toEqual([usual, usual]);
    blame.toggleFileBlame();
    expect(await rows()).toEqual([bands, bands]);
    editors.forEach((editor) => (editor.drawn.length = 0));
    blame.toggleCommits();
    expect(await rows()).toEqual([all, all]);
    // Both halves of a split have it.
    const cells = editors.map(({ drawn }) =>
      drawn.filter(
        ({ ranges, type }) =>
          ranges.length > 0 &&
          (type as unknown as { options: vscode.DecorationRenderOptions })
            .options.before !== undefined,
      ),
    );
    expect(cells.map((one) => one.length > 0)).toEqual([true, true, true]);
    setStyle('bands');
    expect(await rows()).toEqual([bands, bands]);
    blame.toggleCommits();
    blame.toggleFileBlame();
    expect(await rows()).toEqual([usual, usual]);
    // It begins the next time as it was last.
    blame.toggleFileBlame();
    expect(await rows()).toEqual([all, all]);
    blame.dispose();
  });

  it('has a button at the top right that shows the column of commits or hides it', async () => {
    const { context, blame } = await setup();
    const states = () =>
      [CAN_SHOW_COMMITS_CONTEXT_KEY, SHOWS_COMMITS_CONTEXT_KEY].map((key) =>
        context.get(key),
      );
    blame.toggleFileBlame();
    expect(states()).toEqual([true, false]);
    blame.toggleCommits();
    expect(states()).toEqual([true, true]);
    blame.toggleFileBlame();
    expect(states()).toEqual([false, false]);
    const manifest = JSON.parse(
      fs.readFileSync(path.join(__dirname, '../../../../package.json'), 'utf8'),
    );
    const ours = manifest.contributes.menus['editor/title'].filter(
      ({ command }: { command: string }) =>
        command.startsWith('plumbline.fileBlame.'),
    );
    expect(ours).toMatchObject([
      {
        command: 'plumbline.fileBlame.hideCommits',
        when: `${SHOWS_COMMITS_CONTEXT_KEY} && resourceScheme == file`,
      },
      {
        command: 'plumbline.fileBlame.showCommits',
        when: `${CAN_SHOW_COMMITS_CONTEXT_KEY} && !${SHOWS_COMMITS_CONTEXT_KEY} && resourceScheme == file`,
      },
    ]);
    blame.dispose();
  });

  it('has a button for each half, which changes nothing where that is so already', async () => {
    const { context, blame } = await setup();
    const states = () =>
      [CAN_SHOW_COMMITS_CONTEXT_KEY, SHOWS_COMMITS_CONTEXT_KEY].map((key) =>
        context.get(key),
      );
    const after = (isWanted: boolean) => {
      blame.showCommits(isWanted);
      return states();
    };
    expect(after(false)).toEqual([false, false]);
    expect([after(true), after(true)]).toEqual([
      [true, true],
      [true, true],
    ]);
    expect([after(false), after(false)]).toEqual([
      [true, false],
      [true, false],
    ]);
    blame.dispose();
  });

  it('has its commands in the menu of the line numbers, for the file of that menu', async () => {
    const { activate, editors, blame, hasBands } = await setup();
    blame.toggleFileBlame({ uri: {}, lineNumber: 1 });
    expect(await hasBands()).toEqual([false, false]);
    // The file of the menu decides whether it can be had, not the one with the cursor.
    activate(new FakeEditor(new FakeDocument('/elsewhere/c.txt', '')));
    const uri = editors[2]?.document.uri;
    blame.toggleFileBlame({ uri, lineNumber: 2 });
    expect(await hasBands()).toEqual([true, true]);
    const manifest = JSON.parse(
      fs.readFileSync(path.join(__dirname, '../../../../package.json'), 'utf8'),
    );
    const { commandPalette, ...menus } = manifest.contributes.menus;
    const commits = {
      command: 'plumbline.fileBlame.toggleCommits',
      when: CAN_SHOW_COMMITS_CONTEXT_KEY,
    };
    expect(commandPalette).toContainEqual(commits);
    expect(menus['editor/lineNumber/context']).toMatchObject([
      { command: 'plumbline.fileBlame.toggle' },
      commits,
    ]);
    // Whoever knows the words of the list finds the commands by them, and by "blame".
    const { commands } = manifest.contributes;
    const titles = commands
      .filter(({ command }: { command: string }) =>
        command.startsWith('plumbline.fileBlame.'),
      )
      .map(({ title }: { title: string }) => title);
    const { label } = PRESENTATION.statusItem.heatmap;
    expect(titles).toHaveLength(4);
    titles.forEach((words: string) => expect(words).toContain(label));
    expect(label).toMatch(/^Blame /);
    blame.dispose();
  });
});
