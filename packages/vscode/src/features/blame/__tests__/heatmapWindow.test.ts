// filid:contract AC-blame-view-heatmap-window
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import { CAN_SHOW_COMMITS_CONTEXT_KEY } from '../constants/contextKeys';
import type { FileBlameStyle } from '../constants/fileBlame';
import { createBlameAlone } from './helpers/createBlameAlone';
import { hasNoBlame } from '../lib/rules/hasNoBlame';
import {
  answerOf,
  fakeDependencies,
} from '#vscode/__tests__/helpers/fakeDependencies';
import { FakeDocument } from '#vscode/__tests__/helpers/fakeDocument';
import { FakeEditor } from '#vscode/__tests__/helpers/fakeEditor';
import {
  fire,
  resetHost,
  showEditors,
} from '#vscode/__tests__/helpers/fakeVscode';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const M = 'a'.repeat(40);

describe('the heatmap of a window', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    resetHost();
  });

  const fileOf = (name: string) =>
    new FakeDocument(`/repo/${name}.txt`, 'one\ntwo\n');

  /** A window that shows one file, whose blame is there. */
  const setup = async () => {
    const { calls, deps } = fakeDependencies(M);
    /** What the button at the top right was told, each time: whether the heatmap is shown there. */
    const told: unknown[] = [];
    vi.spyOn(vscode.commands, 'executeCommand').mockImplementation(
      async (_, key, value) => {
        if (key === CAN_SHOW_COMMITS_CONTEXT_KEY) {
          told.push(value);
        }
      },
    );
    let style: FileBlameStyle = 'bands';
    /** Turns word wrap off for a language, and tells whether it was written. */
    const turnWrapOff = vi.fn(async (_languageId: string) => true);
    /** What the commands wrote into the setting. */
    const kept: FileBlameStyle[] = [];
    let offered: readonly vscode.QuickPickItem[] = [];
    vi.spyOn(vscode.window, 'showQuickPick').mockImplementation(
      async (given: unknown) => {
        offered = given as readonly vscode.QuickPickItem[];
        return offered.at(-1);
      },
    );
    const first = new FakeEditor(fileOf('first'));
    showEditors([first]);
    const blame = createBlameAlone({
      ...{ ...deps, fileBlameStyle: () => style },
      keepFileBlameStyle: (next) => void kept.push(next),
      turnWrapOff,
      locator: {
        ...deps.locator,
        locate: async (file, signal) =>
          file.startsWith('/repo/')
            ? deps.locator.locate(file, signal)
            : { ok: true, value: undefined },
      },
    });
    /** Lets every blame that was asked for come. */
    const answer = async () => {
      await vi.advanceTimersByTimeAsync(0);
      calls.forEach((call) => call.answer(answerOf(M, 2)));
      await vi.advanceTimersByTimeAsync(0);
    };
    await answer();
    return {
      ...{ answer, blame, calls, first, kept, told, turnWrapOff },
      /** Changes the setting, of which VS Code tells. */
      setStyle: (next: FileBlameStyle) => {
        style = next;
        blame.redraw();
      },
      /** Chooses the heatmap in the list of the status bar, and gives the entry. */
      choose: async () => {
        await blame.showMenu();
        return offered.at(-1);
      },
      /** Has the window show these editors in place of the others, as a change of tabs does. */
      show: async (...editors: FakeEditor[]) => {
        showEditors(editors);
        fire('visibleEditors', editors);
        fire('activeEditor', editors[0]);
        await vi.advanceTimersByTimeAsync(0);
      },
    };
  };

  /** Tells the decorations of the bands from those of the texts. */
  const isBand = (type: unknown) =>
    (type as { options: vscode.DecorationRenderOptions }).options.isWholeLine;
  /** How many ranges of bands an editor shows now. */
  const bandsIn = ({ drawn }: FakeEditor) => {
    const last = new Map<unknown, number>();
    drawn
      .filter(({ type }) => isBand(type))
      .forEach(({ ranges, type }) => last.set(type, ranges.length));
    return [...last.values()].reduce((sum, count) => sum + count, 0);
  };

  it('stays on in a file that is opened later, and goes off everywhere from there', async () => {
    const { answer, blame, first, show } = await setup();
    blame.toggleFileBlame();
    await vi.advanceTimersByTimeAsync(0);
    expect(bandsIn(first)).toBe(1);
    const second = new FakeEditor(fileOf('second'));
    await show(second);
    await answer();
    expect(bandsIn(second)).toBe(1);
    blame.toggleFileBlame();
    await vi.advanceTimersByTimeAsync(0);
    expect(bandsIn(second)).toBe(0);
    // VS Code makes another editor for a file that is shown again.
    const again = new FakeEditor(first.document);
    await show(again);
    expect(bandsIn(again)).toBe(0);
    blame.dispose();
  });

  it('is in every editor in sight, also in both halves of a split', async () => {
    const { answer, blame, first, show } = await setup();
    const half = new FakeEditor(first.document);
    const other = new FakeEditor(fileOf('other'));
    await show(first, half, other);
    await answer();
    blame.toggleFileBlame();
    await vi.advanceTimersByTimeAsync(0);
    expect([first, half, other].map(bandsIn)).toEqual([1, 1, 1]);
    blame.toggleFileBlame();
    expect([first, half, other].map(bandsIn)).toEqual([0, 0, 0]);
    blame.dispose();
  });

  it('is drawn once in a file whose blame is known, without another question', async () => {
    const { answer, blame, calls, first, show } = await setup();
    blame.toggleFileBlame();
    await show(new FakeEditor(fileOf('second')));
    await answer();
    const asked = calls.length;
    const again = new FakeEditor(first.document);
    await show(again);
    expect(calls).toHaveLength(asked);
    const bands = again.drawn.filter(({ type }) => isBand(type));
    expect(bands.map(({ ranges }) => ranges.length)).toEqual([
      ...[1, 0, 0, 0, 0, 0],
    ]);
    blame.dispose();
  });

  it('keeps its button while a file is opened, and draws once the blame is there', async () => {
    const { answer, blame, show, told } = await setup();
    blame.toggleFileBlame();
    told.length = 0;
    const slow = new FakeEditor(fileOf('slow'));
    await show(slow);
    await vi.advanceTimersByTimeAsync(5000);
    expect(bandsIn(slow)).toBe(0);
    await answer();
    expect(bandsIn(slow)).toBe(1);
    expect(new Set(told)).toEqual(new Set([true]));
    blame.dispose();
  });

  it('has no button in a file without a blame, where the list turns it off all the same', async () => {
    const { blame, choose, first, show, told } = await setup();
    const outside = new FakeEditor(new FakeDocument('/elsewhere/c.txt', 'c'));
    await show(outside);
    const off = await choose();
    expect(off?.description).toBeUndefined();
    expect(off?.detail).toBe('$(blank) This file is in no git repository');
    await show(first);
    blame.toggleFileBlame();
    await show(outside);
    expect(told.at(-1)).toBe(false);
    expect(bandsIn(outside)).toBe(0);
    const on = await choose();
    expect(on?.description).toBe('on');
    expect(on?.detail).toBe('$(blank) Color every line by its age');
    await show(first);
    expect(told.at(-1)).toBe(false);
    expect(bandsIn(first)).toBe(0);
    blame.dispose();
  });

  /** What an editor has now beside its bands: the lines with a place in the column, and the texts behind lines. */
  const besideIn = async ({ drawn }: FakeEditor) => {
    await vi.advanceTimersByTimeAsync(0);
    const last = [...new Map(drawn.map((one) => [one.type, one.ranges]))];
    const linesOf = (key: 'after' | 'before') =>
      last
        .filter(
          ([type]) =>
            (type as unknown as { options: vscode.DecorationRenderOptions })
              .options[key],
        )
        .flatMap(([, ranges]) =>
          ranges.map((one) => ('range' in one ? one.range : one).start.line),
        );
    return {
      column: new Set(linesOf('before')).size,
      texts: linesOf('after').length,
    };
  };

  it('has the column of commits in place of the text at the cursor, but not in a comparison', async () => {
    const { blame, first, setStyle, show } = await setup();
    const side = new FakeEditor(first.document);
    side.viewColumn = undefined;
    await show(first, side);
    const alone = { column: 0, texts: 1 };
    const beside = { column: 3, texts: 0 };
    setStyle('bandsAndCommits');
    expect(await besideIn(first)).toEqual(alone);
    blame.toggleFileBlame();
    expect(await besideIn(first)).toEqual(beside);
    expect(await besideIn(side)).toEqual(alone);
    // An editor of its own gets its column a moment later.
    side.viewColumn = 2;
    fire('viewColumn', { textEditor: side, viewColumn: 2 });
    expect(await besideIn(side)).toEqual(beside);
    first.drawn.length = 0;
    first.selection = new vscode.Selection(1, 0, 1, 0);
    fire('selection', { textEditor: first, selections: [first.selection] });
    fire('visibleRanges', { textEditor: first, visibleRanges: [] });
    await vi.advanceTimersByTimeAsync(0);
    expect(first.drawn).toEqual([]);
    blame.toggleFileBlame();
    expect(await besideIn(first)).toEqual(alone);
    blame.dispose();
  });

  it('has the bands alone in a file whose lines wrap, as the settings for its language say', async () => {
    const { blame, first, setStyle, told } = await setup();
    let wordWrap = 'on';
    const scopes = new Set<unknown>();
    vi.spyOn(vscode.workspace, 'getConfiguration').mockImplementation(
      (_section, scope) => {
        scopes.add(scope);
        return {
          get: (name: string, usual: unknown) =>
            name === 'wordWrap' ? wordWrap : usual,
        } as vscode.WorkspaceConfiguration;
      },
    );
    const change = async (value: string) => {
      wordWrap = value;
      fire('configuration', {
        affectsConfiguration: (name: string) => name === 'editor.wordWrap',
      });
      return besideIn(first);
    };
    setStyle('bandsAndCommits');
    blame.toggleFileBlame();
    expect(await besideIn(first)).toEqual({ column: 0, texts: 1 });
    expect(bandsIn(first)).toBe(1);
    // The button is there all the same, for it can bring the column.
    expect(told.at(-1)).toBe(true);
    expect(scopes).toContain(first.document);
    expect(await change('off')).toEqual({ column: 3, texts: 0 });
    expect(told.at(-1)).toBe(true);
    expect(await change('bounded')).toEqual({ column: 0, texts: 1 });
    expect(told.at(-1)).toBe(true);
    blame.dispose();
  });

  /** A window whose first file wraps until `free` was called, and what a press on the message of that file does. */
  const wrapping = async (press: 'the button' | 'nothing') => {
    const all = await setup();
    let wordWrap = 'on';
    vi.spyOn(vscode.workspace, 'getConfiguration').mockImplementation(
      (_section, scope) =>
        ({
          get: (name: string, usual: unknown) =>
            name === 'wordWrap' && scope === all.first.document
              ? wordWrap
              : usual,
        }) as vscode.WorkspaceConfiguration,
    );
    const said = vi.spyOn(vscode.window, 'showInformationMessage');
    said.mockImplementation(async (_text, button) =>
      press === 'nothing' ? undefined : (button as vscode.MessageItem),
    );
    const free = () => (wordWrap = 'off');
    return { ...all, free, said };
  };
  const OFFER = [
    'Commits are not shown where lines wrap. You can turn word wrap off for Plain Text in your user settings.',
    { title: 'Turn Off Word Wrap for Plain Text' },
  ];

  it('changes nothing for the commits in a file whose lines wrap, and offers to end that', async () => {
    const { blame, first, kept, said, show, turnWrapOff } =
      await wrapping('nothing');
    const other = new FakeEditor(fileOf('other'));
    await show(first, other);
    blame.toggleCommits();
    blame.showCommits(true);
    blame.toggleCommits({ uri: first.document.uri, lineNumber: 1 });
    await vi.advanceTimersByTimeAsync(0);
    expect(said.mock.calls).toEqual([OFFER, OFFER, OFFER]);
    expect([kept, turnWrapOff.mock.calls]).toEqual([[], []]);
    // It is not turned on either, which the user did not ask for alone.
    expect(bandsIn(first)).toBe(0);
    await show(other, first);
    blame.toggleCommits();
    expect(kept).toEqual(['bandsAndCommits']);
    expect(said).toHaveBeenCalledTimes(3);
    blame.dispose();
  });

  it.each(['bands', 'bandsAndCommits'] as const)(
    'has the column of commits once word wrap was turned off for the language, from the style %s',
    async (style) => {
      const { blame, first, free, kept, said, setStyle, turnWrapOff } =
        await wrapping('the button');
      turnWrapOff.mockImplementation(async () => {
        free();
        return true;
      });
      setStyle(style);
      if (style === 'bandsAndCommits') {
        // The column is on in the other files already, and is not taken away there.
        blame.toggleFileBlame();
      }
      blame.toggleCommits();
      await vi.advanceTimersByTimeAsync(0);
      expect(turnWrapOff.mock.calls).toEqual([['plaintext']]);
      expect(kept).toEqual(style === 'bands' ? ['bandsAndCommits'] : []);
      expect(bandsIn(first)).toBe(1);
      setStyle('bandsAndCommits');
      expect(await besideIn(first)).toEqual({ column: 3, texts: 0 });
      expect(said).toHaveBeenCalledTimes(1);
      blame.dispose();
    },
  );

  it('turns word wrap off for the language that the message named, whatever the file has become since', async () => {
    const { blame, first, said, turnWrapOff } = await wrapping('the button');
    said.mockImplementation(async (_text, button) => {
      await first.document.chooseLanguage('other');
      return button as vscode.MessageItem | undefined;
    });
    blame.toggleCommits();
    await vi.runOnlyPendingTimersAsync();
    expect(turnWrapOff.mock.calls).toEqual([['plaintext']]);
    blame.dispose();
  });

  it.each([
    [
      'the settings of the workspace wrap them again, which it says',
      true,
      [
        [
          'Word wrap is off for Plain Text in your user settings now, but the settings of this workspace turn it on again, so commits are not shown here.',
        ],
      ],
    ],
    // Whoever writes the settings has said so.
    ['the settings were not written', false, []],
  ])('has no column when %s', async (_, isWritten, more) => {
    const { blame, first, kept, said, turnWrapOff } =
      await wrapping('the button');
    turnWrapOff.mockResolvedValue(isWritten);
    blame.toggleCommits();
    await vi.advanceTimersByTimeAsync(0);
    expect(said.mock.calls).toEqual([OFFER, ...more]);
    expect([kept, bandsIn(first)]).toEqual([[], 0]);
    blame.dispose();
  });

  it('leaves a comparison alone, and draws in an editor that gets its column late', async () => {
    const { blame, first, show, told } = await setup();
    blame.toggleFileBlame();
    const side = new FakeEditor(first.document);
    side.viewColumn = undefined;
    await show(side);
    expect(bandsIn(side)).toBe(0);
    expect(told.at(-1)).toBe(false);
    side.viewColumn = 1;
    fire('viewColumn', { textEditor: side, viewColumn: 1 });
    await vi.advanceTimersByTimeAsync(0);
    expect(bandsIn(side)).toBe(1);
    expect(told.at(-1)).toBe(true);
    blame.dispose();
  });

  it.each([
    ['no file', undefined, true],
    ['a file that is read for the first time', {}, false],
    ['one that git knows nothing of', { isSettled: true }, true],
    [
      'unsaved text that will be blamed',
      { isSettled: true, unsavedText: 'awaited' },
      false,
    ],
    [
      'unsaved text that cannot be blamed',
      { isSettled: true, unsavedText: 'unread' },
      true,
    ],
  ] as const)('knows of %s whether it has no blame', (_, known, isWithout) => {
    const record = known && { generation: 1, shownAt: 0, ...known };
    expect(hasNoBlame(record)).toBe(isWithout);
  });
});
