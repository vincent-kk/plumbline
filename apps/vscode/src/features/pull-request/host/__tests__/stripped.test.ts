// filid:contract AC-pr-review-stripped
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
  type MockInstance,
} from 'vitest';
import * as vscode from 'vscode';
import {
  fire,
  resetHost,
  showEditors,
  window as host,
} from '#vscode/__tests__/helpers/fakeVscode';
import type {
  CommentJudge,
  CommentVerdict,
} from '@plumbline/core/features/pull-request/diff';
import {
  createStripped,
  type Strippable,
  type Stripped,
} from '../lib/stripped/createStripped';
import { createFileWay, type FileWay } from '../lib/open/createFileWay';
import { reviewSetup } from './helpers/reviewSetup';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

type Uri = ReturnType<typeof vscode.Uri.file>;
type Answer = Awaited<ReturnType<CommentJudge['withoutComments']>>;
const [LEFT, RIGHT, OTHER] = ['/old', '/new', '/other'].map((path) =>
  vscode.Uri.file(path),
) as [Uri, Uri, Uri];
const PAIR = { left: String(LEFT), right: String(RIGHT) };
const TEXTS: Answer = {
  ...{ kind: 'stripped', base: 'f(1);', head: 'f(2);' },
  ...{ baseLines: [0], headLines: [4, 7, 30], isWhole: false },
};
const comparing = (left: Uri, right: Uri) => ({
  input: new vscode.TabInputTextDiff(left, right),
});
/** Shows tabs in one group, the first one in front. */
const showTabs = (...tabs: unknown[]) => {
  const [activeTab] = tabs;
  host.tabGroups.activeTabGroup = { activeTab, tabs };
  host.tabGroups.all = [{ activeTab, tabs }];
  fire('tabs', {});
};

describe('a comparison without comments', () => {
  let stripped: Stripped;
  let fileWay: FileWay;
  let run: MockInstance<typeof vscode.commands.executeCommand>;
  let told: MockInstance<typeof vscode.window.showInformationMessage>;
  let textOf: (uri: unknown) => unknown;
  /** What VS Code was told before any comparison was there. */
  let first: unknown[][];
  beforeEach(() => {
    const provide = vi.spyOn(
      vscode.workspace,
      'registerTextDocumentContentProvider',
    );
    run = vi.spyOn(vscode.commands, 'executeCommand');
    told = vi.spyOn(vscode.window, 'showInformationMessage');
    fileWay = createFileWay();
    stripped = createStripped(fileWay);
    first = [...run.mock.calls];
    run.mockClear();
    const [, provider] = provide.mock.calls[0]!;
    textOf = (uri) =>
      Reflect.apply(provider.provideTextDocumentContent, provider, [uri]);
  });
  afterEach(() => {
    stripped.dispose();
    fileWay.dispose();
    resetHost();
    vi.restoreAllMocks();
  });
  const file = (
    read: Strippable['read'] = async () => TEXTS,
    back: Strippable['back'] = async () => undefined,
  ): Strippable => ({
    ...{ path: 'src/a.ts', span: 'b ↔ a', read, back },
    onMade: () => undefined,
  });
  const opened = () =>
    run.mock.calls.filter(([command]) => command === 'vscode.diff');
  const contextOf = (name: string) =>
    run.mock.calls
      .filter(([, key]) => key === name)
      .map(([, , isOffered]) => isOffered);
  const offers = () => contextOf('plumbline.canCompareWithoutComments');
  const ways = () => contextOf('plumbline.canCompareWithComments');
  /** Shows each comparison that is opened in a tab of its own, before those that are there. */
  const showOpened = () =>
    run.mockImplementation(async (command, ...rest) => {
      if (command === 'vscode.diff') {
        const [left, right] = rest as [Uri, Uri];
        const [group] = host.tabGroups.all as { tabs: unknown[] }[];
        showTabs(comparing(left, right), ...(group?.tabs ?? []));
      }
    });

  it('has no button in a window that still holds what an extension host before this one said', () => {
    expect(first).toEqual([
      ['setContext', 'plumbline.canOpenComparedFile', false],
      ['setContext', 'plumbline.canCompareWithComments', false],
      ['setContext', 'plumbline.canCompareWithoutComments', false],
    ]);
  });

  it('is offered whenever the judged comparison is in front, opened before or after', () => {
    const [ours, another] = [comparing(LEFT, RIGHT), comparing(OTHER, RIGHT)];
    showTabs(ours);
    expect(offers()).toEqual([]);
    stripped.offer(PAIR, file());
    showTabs(another, ours);
    expect(offers()).toEqual([true, false]);
    // Another group comes to the front, and no tab changes.
    host.tabGroups.activeTabGroup = { activeTab: ours, tabs: [ours] };
    fire('tabGroups', {});
    expect(offers().slice(2)).toEqual([true]);
    // Two quick presses close its tab and open it again.
    showTabs(another);
    showTabs();
    showTabs(ours);
    expect(offers().slice(3)).toEqual([false, true]);
    expect(run.mock.calls[0]?.[1]).toBe('plumbline.canCompareWithoutComments');
  });

  it('keeps nothing of a comparison that is closed once another one is offered', () => {
    const [ours, another] = [comparing(LEFT, RIGHT), comparing(OTHER, RIGHT)];
    showTabs(ours);
    stripped.offer(PAIR, file());
    showTabs(another, ours);
    stripped.offer({ ...PAIR, left: String(OTHER) }, file());
    showTabs(ours, another);
    expect(offers()).toEqual([true, false, true]);
    showTabs(another);
    stripped.offer({ ...PAIR, left: String(OTHER) }, file());
    showTabs(ours, another);
    expect(offers()).toEqual([true, false, true, false]);
  });

  it('opens both texts, under a title that says what is left out', async () => {
    showTabs(comparing(LEFT, RIGHT));
    stripped.offer(PAIR, file());
    await stripped.open();
    const [, left, right, title] = opened()[0] ?? [];
    expect([left, right].map(textOf)).toEqual(['f(1);', 'f(2);']);
    expect(title).toBe('src/a.ts without comments (b ↔ a)');
    // The ending gives the language, and equal paths are one file to VS Code.
    const paths = [left, right].map((uri) => (uri as Uri).path);
    expect(paths).toEqual(['/src/a.ts', '/src/a.ts']);
  });

  it('says that a text is gone once it was closed, and never gives its address again', async () => {
    showTabs(comparing(LEFT, RIGHT));
    stripped.offer(PAIR, file());
    await stripped.open();
    await stripped.open();
    const [first, second] = opened().map(([, left]) => left);
    fire('closeDocument', { uri: first });
    expect(textOf(first)).toMatch(/Open the comparison again/);
    expect(textOf(second)).toBe('f(1);');
    expect(String(first)).not.toBe(String(second));
  });

  it('forgets the texts of a comparison that could not be opened, and opens it anew at a later press', async () => {
    let fails = true;
    run.mockImplementation(async (command) => {
      if (command === 'vscode.diff' && fails) {
        throw new Error('no editor');
      }
    });
    showTabs(comparing(LEFT, RIGHT));
    stripped.offer(PAIR, file());
    await expect(stripped.open()).rejects.toThrow('no editor');
    const [, left, right] = opened()[0] ?? [];
    expect([left, right].map(textOf)).toEqual([
      expect.stringMatching(/Open the comparison again/),
      expect.stringMatching(/Open the comparison again/),
    ]);
    fails = false;
    await stripped.choose(PAIR, file(), async () => undefined);
    const [, again, other] = opened()[1] ?? [];
    expect([again, other].map(textOf)).toEqual(['f(1);', 'f(2);']);
  });

  it('has a way back while it is in front, which opens the first one and closes this one', async () => {
    const closed = vi.spyOn(vscode.window.tabGroups, 'close');
    const ours = comparing(LEFT, RIGHT);
    const back = vi.fn(async () => showTabs(ours, ...tabsNow()));
    const tabsNow = () =>
      (host.tabGroups.all as { tabs: unknown[] }[]).flatMap(({ tabs }) => tabs);
    showOpened();
    showTabs(ours);
    stripped.offer(PAIR, file(undefined, back));
    await stripped.back();
    expect([ways(), back.mock.calls]).toEqual([[], []]);
    await stripped.open();
    expect([offers(), ways()]).toEqual([[true, false], [true]]);
    const [without] = tabsNow();
    await stripped.back();
    expect(back).toHaveBeenCalledTimes(1);
    expect(closed.mock.calls).toEqual([[[without], true]]);
    expect([offers().at(-1), ways().at(-1)]).toEqual([true, false]);
  });

  it('leads to the file on the disk, at the line that is in sight', async () => {
    const canOpen = () => contextOf('plumbline.canOpenComparedFile');
    const files = () =>
      run.mock.calls
        .filter(([command]) => command === 'vscode.open')
        .map(([, uri, options]) => {
          const { preview, selection } = options as {
            preview: boolean;
            selection: vscode.Range;
          };
          return [String(uri), preview, selection.start.line];
        });
    showOpened();
    showTabs(comparing(LEFT, RIGHT));
    const isHere = async () => true;
    stripped.offer(PAIR, { ...file(), onDisk: { uri: RIGHT, isHere } });
    await fileWay.open();
    expect([canOpen(), files()]).toEqual([[], []]);
    await stripped.open();
    expect(canOpen()).toEqual([true]);
    const [, , right] = opened()[0] ?? [];
    const editor = {
      document: { uri: right },
      selection: new vscode.Selection(1, 2, 1, 2),
      visibleRanges: [new vscode.Range(0, 0, 1, 0)],
    };
    showEditors([{ document: { uri: LEFT } }, editor]);
    await fileWay.open();
    // The user scrolled on, and the cursor stayed behind.
    editor.visibleRanges = [new vscode.Range(2, 0, 9, 0)];
    await fileWay.open();
    // The empty line that VS Code shows after a last line end.
    const last = {
      ...editor,
      selection: new vscode.Selection(3, 0, 3, 0),
      visibleRanges: [new vscode.Range(0, 0, 3, 0)],
    };
    showEditors([last]);
    await fileWay.open();
    // The same comparison in two groups, and the user is in the second one.
    showEditors([
      editor,
      { ...last, selection: new vscode.Selection(0, 0, 0, 0) },
    ]);
    host.activeTextEditor = host.visibleTextEditors[1];
    await fileWay.open();
    expect(files()).toEqual([
      [String(RIGHT), false, 7],
      [String(RIGHT), false, 30],
      [String(RIGHT), false, 31],
      [String(RIGHT), false, 4],
    ]);
    showTabs(comparing(LEFT, RIGHT));
    expect(canOpen()).toEqual([true, false]);
  });

  it('leads to no file when the comparison has another commit on its right', async () => {
    showOpened();
    showTabs(comparing(LEFT, RIGHT));
    stripped.offer(PAIR, file());
    await stripped.open();
    await fileWay.open();
    expect(contextOf('plumbline.canOpenComparedFile')).toEqual([]);
    expect(run.mock.calls.map(([command]) => command)).not.toContain(
      'vscode.open',
    );
  });

  it('has no tab to close when the first one took its place', async () => {
    const closed = vi.spyOn(vscode.window.tabGroups, 'close');
    const back = async () => showTabs(comparing(LEFT, RIGHT));
    showOpened();
    showTabs(comparing(LEFT, RIGHT));
    stripped.offer(PAIR, file(undefined, back));
    await stripped.open();
    await stripped.back();
    expect(closed).not.toHaveBeenCalled();
  });

  it('has no way back in a tab that VS Code restored', () => {
    const [left, right] = ['base', 'head'].map((query) =>
      vscode.Uri.from({
        ...{ scheme: 'plumbline-without-comments', path: '/src/a.ts', query },
      }),
    ) as [Uri, Uri];
    showTabs(comparing(left, right));
    expect(ways()).toEqual([]);
  });

  it.each<[string, Strippable['read'], string]>([
    [
      'without a judgement',
      async () => ({ kind: 'not-judged', why: 'syntax' }),
      'src/a.ts: Comments not judged: could not be parsed',
    ],
    [
      'after a failure',
      () => Promise.reject(new Error('secret text')),
      'src/a.ts: Comments not judged',
    ],
    [
      'when only comments differ',
      async () => ({ ...TEXTS, base: 'f(2);' }),
      'Without its comments, src/a.ts is the same on both sides',
    ],
    [
      'when it has no comment',
      async () => ({ ...TEXTS, isWhole: true }),
      'There is no comment to leave out of src/a.ts',
    ],
  ])(
    'opens nothing %s, and says why for a moment',
    async (_, read, message) => {
      const line = vi.spyOn(vscode.window, 'setStatusBarMessage');
      showTabs(comparing(LEFT, RIGHT));
      stripped.offer(PAIR, file(read));
      await stripped.open();
      expect([opened(), told.mock.calls]).toEqual([[], []]);
      expect(line.mock.calls).toEqual([[message, 5000]]);
      expect([offers().at(-1), ways().at(-1)]).toEqual([false, true]);
    },
  );

  it('opens nothing for a comparison that it does not know', async () => {
    showTabs(comparing(OTHER, RIGHT));
    stripped.offer(PAIR, file());
    await stripped.open();
    expect([opened(), told.mock.calls]).toEqual([[], []]);
  });

  it('comes no more once something else is in front, but does when its row was pressed again', async () => {
    let answer = () => {};
    const slow = file(
      () => new Promise((done) => (answer = () => done(TEXTS))),
    );
    const pressed = async (meanwhile: () => void) => {
      showTabs(comparing(LEFT, RIGHT));
      stripped.offer(PAIR, slow);
      const opening = stripped.open();
      meanwhile();
      answer();
      await opening;
      return opened().length;
    };
    expect(await pressed(() => showTabs(comparing(OTHER, RIGHT)))).toBe(0);
    expect(await pressed(() => showTabs())).toBe(0);
    expect(await pressed(() => stripped.offer(PAIR, file()))).toBe(1);
  });

  it('is opened once for two presses, and ends the reading for the first', async () => {
    const signals: AbortSignal[] = [];
    const answers: (() => void)[] = [];
    showTabs(comparing(LEFT, RIGHT));
    stripped.offer(
      PAIR,
      file((signal) => {
        signals.push(signal);
        return new Promise((done) => answers.push(() => done(TEXTS)));
      }),
    );
    const presses = [stripped.open(), stripped.open()];
    expect(signals.map(({ aborted }) => aborted)).toEqual([true, false]);
    answers.forEach((answer) => answer());
    await Promise.all(presses);
    expect(opened()).toHaveLength(1);
  });

  it('is offered by the reviewer whatever is known of the language, and leads back to the same comparison', async () => {
    let verdict: CommentVerdict = { kind: 'not-judged', why: 'language' };
    const read: string[] = [];
    const {
      press,
      read: readPull,
      reviewer,
    } = reviewSetup({
      comments: {
        judge: async () => verdict,
        judgeAll: async () => [],
        withoutComments: async ({ root }, { path }) => {
          read.push([root, path].join(' '));
          return TEXTS;
        },
      },
    });
    run.mockImplementation(async (command, ...rest) => {
      if (command === 'vscode.diff') {
        const [left, right] = rest as [Uri, Uri];
        showEditors([left, right].map((uri) => ({ document: { uri } })));
        showTabs(comparing(left, right));
      }
    });
    await readPull();
    const openFile = async () => {
      await press({ kind: 'open', of: '', path: 'a.txt' });
      await new Promise(setImmediate);
      return offers().at(-1);
    };
    expect(await openFile()).toBe(true);
    await reviewer.compareWithoutComments();
    expect(read).toEqual(['/repo a.txt']);
    expect(opened().at(-1)?.[3]).toBe(
      'a.txt without comments (bbbbbbb ↔ aaaaaaa)',
    );
    // The comparison that comes back is the same one, and is judged again.
    const [first] = opened();
    verdict = { kind: 'not-judged', why: 'syntax' };
    await reviewer.compareWithComments();
    await new Promise(setImmediate);
    const named = (call: readonly unknown[] = []) =>
      call.slice(1, 4).map(String);
    expect(named(opened().at(-1))).toEqual(named(first));
    expect(offers().at(-1)).toBe(true);
    // It leads to its file again, though its own tab was closed while another file was opened.
    await reviewer.compareWithoutComments();
    const [, left, right] = opened().at(-1) as [string, Uri, Uri];
    await press({ kind: 'open', of: '', path: 'docs/b.md' });
    showTabs(comparing(left, right));
    await reviewer.compareWithComments();
    expect(named(opened().at(-1))).toEqual(named(first));
    expect(contextOf('plumbline.canOpenComparedFile').at(-1)).toBe(true);
    reviewer.dispose();
  });
});
