// filid:contract AC-revisions-changes
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import type { CommitFile } from '@plumbline/core/tools/blame-engine/history';
import {
  fire,
  listenerCount,
  resetHost,
} from '#vscode/__tests__/helpers/fakeVscode';
import { openChange } from '../lib/changes/openChange';
import { openChanges } from '../lib/changes/openChanges';
import { openVersion } from '../lib/changes/openVersion';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const BASE = 'b'.repeat(40);
const HEAD = 'a'.repeat(40);
const OLD_ID = '1'.repeat(40);
const NEW_ID = '2'.repeat(40);
const WORKTREE = {
  root: '/repo',
  gitDir: '/repo/.git',
  commonDir: '/repo/.git',
  partialClone: false,
};
const file = (path: string, more: Partial<CommitFile> = {}): CommitFile => ({
  status: 'modified',
  path,
  oldMode: '100644',
  newMode: '100644',
  oldId: OLD_ID,
  newId: NEW_ID,
  ...more,
});

/** Says what a document's address names: `<commit letter> <path>` or `file <path>`. */
const nameOf = (uri: vscode.Uri | undefined) => {
  if (uri?.scheme !== 'plumbline-revision') {
    return uri && `file ${uri.path}`;
  }
  const { commit, path, content } = JSON.parse(uri.query);
  expect(content).toBe(commit === BASE ? OLD_ID : NEW_ID);
  const name = Buffer.from(path, 'hex').toString();
  // VS Code takes sides with unlike paths for a renamed file, and looks for the folder of the workspace by them.
  expect(uri.path).toBe(`/repo/${name}`);
  return `${commit[0]} ${name}`;
};

describe('the comparison of several files', () => {
  afterEach(() => vi.restoreAllMocks());

  const open = async (span: { base?: string }, files: CommitFile[]) => {
    const run = vi.spyOn(vscode.commands, 'executeCommand');
    const wasOpened = await openChanges(
      'Title',
      WORKTREE,
      { ...span, head: HEAD },
      files,
    );
    const [call] = run.mock.calls;
    const rows = (call?.[2] ?? []) as vscode.Uri[][];
    return {
      wasOpened,
      command: call?.slice(0, 2),
      rows: rows.map((row) => row.map(nameOf)),
    };
  };

  it('has both sides of every kind of change, under their paths then', async () => {
    const { wasOpened, command, rows } = await open({ base: BASE }, [
      file('src/ü.txt'),
      file('new', { status: 'added' }),
      file('gone', { status: 'deleted' }),
      file('to', { status: 'renamed', oldPath: 'from' }),
      file('link', { status: 'retyped', newMode: '120000' }),
    ]);
    expect(wasOpened).toBe(true);
    expect(command).toEqual(['vscode.changes', 'Title']);
    expect(rows).toEqual([
      ['file /repo/src/ü.txt', 'b src/ü.txt', 'a src/ü.txt'],
      ['file /repo/new', undefined, 'a new'],
      ['file /repo/gone', 'b gone', undefined],
      ['file /repo/to', 'b from', 'a to'],
      ['file /repo/link', 'b link', 'a link'],
    ]);
  });

  it('has no left side without a base', async () => {
    const { rows } = await open({}, [file('a')]);
    expect(rows).toEqual([['file /repo/a', undefined, 'a a']]);
  });

  it('leaves out a submodule, and is not opened when nothing is left', async () => {
    const submodule = file('lib', { newMode: '160000' });
    expect((await open({ base: BASE }, [submodule, file('a')])).rows).toEqual([
      ['file /repo/a', 'b a', 'a a'],
    ]);
    vi.restoreAllMocks();
    const none = await open({ base: BASE }, [submodule]);
    expect(none).toEqual({ wasOpened: false, command: undefined, rows: [] });
  });
});

describe('the comparison of several files at a place', () => {
  const AT = '_workbench.openMultiDiffEditor';
  const files = [
    file('a'),
    file('src/b', { status: 'added' }),
    file('gone', { status: 'deleted' }),
  ];
  const { tabGroups } = vscode.window as unknown as {
    tabGroups: { activeTabGroup: { activeTab: object | undefined } };
  };
  const show = (label?: string) => {
    const activeTab = label === undefined ? undefined : { label };
    tabGroups.activeTabGroup = { activeTab };
    fire('tabs', undefined);
  };
  let calls: unknown[][];
  /** Whether VS Code has the command that can bring a file into sight. */
  let isThere: boolean;
  beforeEach(() => {
    calls = [];
    isThere = true;
    vi.spyOn(vscode.commands, 'executeCommand').mockImplementation(
      async (...call) => {
        if (call[0] === AT && !isThere) {
          throw new Error(`command '${AT}' not found`);
        }
        calls.push(call);
        if ((call[1] as Partial<Request>).reveal === undefined) {
          show('Title (3 files)');
        }
      },
    );
  });
  afterEach(() => {
    vi.restoreAllMocks();
    resetHost();
  });

  interface Request {
    readonly title: string;
    readonly multiDiffSourceUri: vscode.Uri;
    readonly resources: {
      originalUri?: vscode.Uri;
      modifiedUri?: vscode.Uri;
    }[];
    readonly reveal?: { modifiedUri: vscode.Uri; range?: object };
  }
  const requests = () => calls.map(([, request]) => request as Request);
  const open = async (place: Parameters<typeof openChanges>[4]) => {
    const span = { base: BASE, head: HEAD };
    expect(await openChanges('Title', WORKTREE, span, files, place)).toBe(true);
  };
  /** Has VS Code draw the first file, by an editor of its own each time. */
  const draw = async (uri = requests()[0]?.resources?.[0]?.modifiedUri) => {
    const drawn = { document: { uri } };
    vscode.window.visibleTextEditors = [
      ...vscode.window.visibleTextEditors,
      drawn as unknown as vscode.TextEditor,
    ];
    fire('visibleEditors', undefined);
    await new Promise((done) => setTimeout(done));
  };

  it('brings the file of the place into sight at its line, once VS Code has drawn one and in the same tab', async () => {
    await open({ path: 'src/b', line: 7 });
    const [first] = requests();
    expect(calls.map(([command]) => command)).toEqual([AT]);
    expect(first).not.toHaveProperty('reveal');
    expect(first?.title).toBe('Title');
    expect(
      first?.resources.map((one) =>
        [one.originalUri, one.modifiedUri].map(nameOf),
      ),
    ).toEqual([
      ['b a', 'a a'],
      [undefined, 'a src/b'],
      ['b gone', undefined],
    ]);
    await draw(vscode.Uri.file('/repo/a'));
    expect(calls).toHaveLength(1);
    await draw();
    await draw();
    expect(calls.map(([command]) => command)).toEqual([AT, AT]);
    const { reveal, ...second } = requests()[1]!;
    expect(second).toEqual(first);
    expect(nameOf(reveal?.modifiedUri)).toBe('a src/b');
    expect(reveal?.range).toEqual({
      ...{ startLineNumber: 7, startColumn: 1 },
      ...{ endLineNumber: 7, endColumn: 1 },
    });
  });

  it('has the file alone in sight without a line', async () => {
    await open({ path: 'a' });
    await draw();
    expect(requests()[1]).toHaveProperty('reveal.modifiedUri');
    expect(requests()[1]).not.toHaveProperty('reveal.range');
  });

  it('takes a tab of its own each time, and no editor that was there before for a drawn one', async () => {
    await open({ path: 'a' });
    await draw();
    await open({ path: 'a' });
    fire('visibleEditors', undefined);
    await new Promise((done) => setTimeout(done));
    expect(calls).toHaveLength(3);
    await draw();
    const [first, , third, fourth] = requests().map((one) =>
      String(one.multiDiffSourceUri),
    );
    expect(third).not.toBe(first);
    expect(fourth).toBe(third);
  });

  it.each<[string, () => Promise<unknown> | void]>([
    ['went to another tab', () => show('other.txt')],
    ['closed the tab', () => show()],
  ])('stays where the user is who %s meanwhile', async (_, leave) => {
    await open({ path: 'src/b', line: 7 });
    const own = tabGroups.activeTabGroup;
    await leave();
    // Also when they come back: they have seen the first file then.
    tabGroups.activeTabGroup = own;
    await draw();
    const seen = requests().map(({ reveal }) => nameOf(reveal?.modifiedUri));
    expect(seen).not.toContain('a src/b');
  });

  it('is only that of the last press when two come before the first tab is open', async () => {
    await Promise.all([open({ path: 'src/b' }), open({ path: 'a' })]);
    await draw();
    const seen = requests().map(({ reveal }) => nameOf(reveal?.modifiedUri));
    expect(seen).toEqual([undefined, undefined, 'a a']);
  });

  it('stays where the user is who went to another tab before this one was open', async () => {
    const opening = open({ path: 'src/b' });
    show('other.txt');
    await opening;
    await draw();
    expect(calls).toHaveLength(1);
  });

  it.each<[string, () => Promise<unknown> | void]>([
    ['one was drawn', () => draw()],
    ['the user went elsewhere', () => show('other.txt')],
  ])('listens to nothing any more once %s', async (_, end) => {
    const heard = () =>
      ['visibleEditors', 'tabs', 'tabGroups'].map(listenerCount);
    await open({ path: 'a' });
    expect(heard()).toEqual([1, 1, 1]);
    await end();
    expect(heard()).toEqual([0, 0, 0]);
  });

  it.each([
    ['is not among them', { path: 'other', line: 7 }],
    ['is not there after', { path: 'gone', line: 7 }],
  ])('is opened as without a place when the file %s', async (_, place) => {
    await open(place);
    expect(calls.map(([command]) => command)).toEqual(['vscode.changes']);
  });

  it('is opened by the public command where VS Code has not the other one', async () => {
    isThere = false;
    await open({ path: 'a', line: 1 });
    await draw();
    expect(calls.map(([command]) => command)).toEqual(['vscode.changes']);
    expect(calls[0]?.[2]).toHaveLength(3);
  });
});

describe('the comparison of one file', () => {
  afterEach(() => vi.restoreAllMocks());

  const open = async (span: { base?: string }, one: CommitFile) => {
    const run = vi.spyOn(vscode.commands, 'executeCommand');
    const titleOf = (left?: string, right?: string) =>
      `${left?.[0] ?? 'none'} to ${right?.[0] ?? 'none'}`;
    await openChange(WORKTREE, { ...span, head: HEAD }, one, titleOf);
    const [command, left, right, title, options] = run.mock.calls[0] ?? [];
    const sides = [left, right] as vscode.Uri[];
    return { command, title, options, sides };
  };

  it('has both sides, named by their commits', async () => {
    const { sides, ...rest } = await open({ base: BASE }, file('a.txt'));
    expect(rest).toEqual({
      ...{ command: 'vscode.diff', title: 'b to a' },
      options: { preview: true },
    });
    expect(sides.map(nameOf)).toEqual(['b a.txt', 'a a.txt']);
  });

  it('has an empty side where the file is not there', async () => {
    const added = file('a.txt', { status: 'added' });
    const deleted = file('a.txt', { status: 'deleted' });
    const [one, other, first] = [
      await open({ base: BASE }, added),
      await open({ base: BASE }, deleted),
      await open({}, added),
    ];
    expect([one.title, other.title, first.title]).toEqual([
      ...['none to a', 'b to none', 'none to a'],
    ]);
    expect(nameOf(one.sides[1])).toBe('a a.txt');
    expect(nameOf(other.sides[0])).toBe('b a.txt');
    expect(one.sides[0]?.query).toBe(other.sides[1]?.query);
  });

  it('is not opened for a submodule', async () => {
    const module = file('m', { oldMode: '160000', newMode: '160000' });
    expect((await open({ base: BASE }, module)).command).toBeUndefined();
  });
});

describe('one version of a file', () => {
  afterEach(() => vi.restoreAllMocks());

  it('is that of the newer commit, or the last one of a deleted file, when it is a text', async () => {
    const opened = vi.spyOn(vscode.workspace, 'openTextDocument');
    const span = { base: BASE, head: HEAD };
    for (const one of [
      file('new', { oldPath: 'old', status: 'renamed' }),
      file('gone', { status: 'deleted' }),
      file('module', { oldMode: '160000', newMode: '160000' }),
    ]) {
      await openVersion(WORKTREE, span, one);
    }
    const names = opened.mock.calls.map(([uri]) =>
      nameOf(uri as vscode.Uri | undefined),
    );
    expect(names).toEqual(['a new', 'b gone']);
  });
});
