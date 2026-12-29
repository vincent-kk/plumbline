// filid:contract AC-revisions-in-place
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import type { CommitFile } from '@plumbline/core/tools/blame-engine/history';
import { resetHost } from '#vscode/__tests__/helpers/fakeVscode';
import { openChanges } from '../lib/changes/openChanges';
import { openInPlaceOf } from '../lib/changes/openInPlaceOf';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const HEAD = 'a'.repeat(40);
const BASE = 'b'.repeat(40);
const WORKTREE = {
  root: '/repo',
  gitDir: '/repo/.git',
  commonDir: '/repo/.git',
  partialClone: false,
};
interface Tab {
  readonly label: string;
  readonly isPreview: boolean;
  readonly isPinned: boolean;
  group: Group;
}
interface Group {
  readonly viewColumn: number;
  readonly isActive: boolean;
  activeTab: Tab | undefined;
  tabs: Tab[];
}

describe('a comparison in the place of another one', () => {
  let did: string[];
  const { tabGroups } = vscode.window as unknown as {
    tabGroups: { activeTabGroup: Group; all: Group[] };
  };
  const tabOf = (name: string, group: Group): Tab => ({
    ...{ label: name.replace(/[!^]$/, ''), isPreview: !/[!^]$/.test(name) },
    ...{ isPinned: name.endsWith('^'), group },
  });
  /** Shows groups of tabs, the first tab of each in front; a kept one ends with "!", a pinned one with "^". The last group has the focus. */
  const show = (...groups: string[][]) => {
    tabGroups.all = groups.map((names, at) => {
      const group: Group = {
        viewColumn: at + 1,
        get isActive() {
          return tabGroups.activeTabGroup === group;
        },
        ...{ activeTab: undefined, tabs: [] },
      };
      group.tabs = names.map((name) => tabOf(name, group));
      group.activeTab = group.tabs[0];
      return group;
    });
    tabGroups.activeTabGroup = tabGroups.all.at(-1)!;
  };
  /**
   * Opens "New" in the group with the focus, as VS Code does: in the place of a tab that is not kept, or behind the one in front.
   * @param meanwhile - What the user does while it opens.
   */
  const open = async (meanwhile: () => void = () => undefined) => {
    const isOpened = await openInPlaceOf('Title', 'New', async () => {
      did.push('open');
      const group = tabGroups.activeTabGroup;
      const tab = tabOf('New (9 files)', group);
      const replaced = group.tabs.findIndex(({ isPreview }) => isPreview);
      const behind = group.tabs.indexOf(group.activeTab!) + 1;
      group.tabs =
        replaced === -1
          ? group.tabs.toSpliced(behind, 0, tab)
          : group.tabs.with(replaced, tab);
      group.activeTab = tab;
      meanwhile();
    });
    return { did, isOpened };
  };
  const moved = (value: number) =>
    `moveActiveEditor ${JSON.stringify({ to: 'position', by: 'tab', value })}`;
  const [KEEP, PIN] = [
    ...['workbench.action.keepEditor', 'workbench.action.pinEditor'],
  ];
  const closing = vi.fn(async (tab: Tab) => {
    const { group } = tab;
    group.tabs = group.tabs.filter((one) => one !== tab);
    group.activeTab = group.tabs[0];
    // A group goes with its last tab, and another one has the focus.
    if (group.tabs.length === 0 && tabGroups.all.length > 1) {
      tabGroups.all = tabGroups.all.filter((one) => one !== group);
      tabGroups.activeTabGroup = tabGroups.all[0]!;
    }
    return true;
  });
  beforeEach(() => {
    did = [];
    vi.spyOn(vscode.commands, 'executeCommand').mockImplementation(
      async (command, given) => {
        did.push(given ? `${command} ${JSON.stringify(given)}` : command);
        const ordinals = ['First', 'Second', 'Third'];
        const at = ordinals.findIndex((one) => command.includes(`focus${one}`));
        tabGroups.activeTabGroup =
          tabGroups.all.find(({ viewColumn }) => viewColumn === at + 1) ??
          tabGroups.activeTabGroup;
      },
    );
    vi.spyOn(vscode.window.tabGroups, 'close').mockImplementation(
      async (tab) => {
        const own = tab as unknown as Tab;
        did.push(`close ${own.label} in ${own.group.viewColumn}`);
        return closing(own);
      },
    );
  });
  afterEach(() => {
    vi.restoreAllMocks();
    resetHost();
  });

  it('is opened once a kept one was closed, and is kept in its place', async () => {
    show(['Title (4 files)!', 'a.ts!']);
    expect(await open()).toEqual({
      did: ['close Title (4 files) in 1', 'open', KEEP, moved(1)],
      isOpened: true,
    });
  });

  it('is pinned as the other one was', async () => {
    show(['a.ts^', 'Title (4 files)^', 'b.ts!']);
    expect((await open()).did.slice(-2)).toEqual([PIN, moved(2)]);
  });

  it('leaves it to VS Code to replace a tab that was not kept', async () => {
    show(['Title (4 files)', 'a.ts!']);
    expect((await open()).did).toEqual(['open']);
    expect(tabGroups.all[0]?.tabs[0]?.label).toBe('New (9 files)');
  });

  it('is opened in the group of the other one, whatever has the focus', async () => {
    show(['a.ts!'], ['Title (4 files)!', 'c.ts!'], ['b.ts!']);
    expect((await open()).did).toEqual([
      ...['close Title (4 files) in 2'],
      'workbench.action.focusSecondEditorGroup',
      ...['open', KEEP, moved(1)],
    ]);
    // Also when another group gets the focus while the other one closes.
    show(['a.ts!'], ['Title (4 files)!', 'c.ts!']);
    did = [];
    closing.mockImplementationOnce(async ({ group }) => {
      group.tabs = group.tabs.slice(1);
      tabGroups.activeTabGroup = tabGroups.all[0]!;
      return true;
    });
    expect((await open()).did.slice(1, 3)).toEqual([
      ...['workbench.action.focusSecondEditorGroup', 'open'],
    ]);
  });

  it('is opened where the focus is when the group went with its only tab', async () => {
    show(['a.ts!', 'b.ts!'], ['Title (4 files)!']);
    expect((await open()).did).toEqual([
      ...['close Title (4 files) in 2', 'open', KEEP],
    ]);
  });

  it.each([
    [
      'another tab',
      () => {
        const group = tabGroups.activeTabGroup;
        group.activeTab = group.tabs.find(({ label }) => label === 'a.ts');
      },
    ],
    ['another group', () => (tabGroups.activeTabGroup = tabGroups.all[0]!)],
  ])('touches nothing once the user went to %s', async (_, meanwhile) => {
    show(['b.ts!'], ['Title (4 files)!', 'a.ts!']);
    expect(await open(meanwhile)).toEqual({
      did: ['close Title (4 files) in 2', 'open'],
      isOpened: true,
    });
  });

  it.each([
    ['gives false', async () => false],
    [
      'fails',
      async () => {
        throw new Error('Tab close: Invalid tab not found!');
      },
    ],
  ])('is not opened when closing the other one %s', async (_, end) => {
    show(['Title (4 files)!', 'a.ts!']);
    closing.mockImplementationOnce(end);
    expect(await open()).toEqual({
      ...{ did: ['close Title (4 files) in 1'], isOpened: false },
    });
  });

  it('takes the place of the one in front, first where the focus is', async () => {
    show(['Title (4 files)!'], ['a.ts!', 'Title (4 files)!']);
    expect((await open()).did[0]).toBe('close Title (4 files) in 1');
    did = [];
    show(['Title (4 files)!'], ['Title (4 files)!']);
    expect((await open()).did[0]).toBe('close Title (4 files) in 2');
  });

  it('takes the place of one that is behind another tab', async () => {
    show(['a.ts!', 'Title (4 files)!']);
    expect((await open()).did.at(-1)).toBe(moved(2));
  });

  it.each([
    ['has another title', 'The Title (4 files)!'],
    ['is a document and no comparison', 'Title.patch!'],
  ])('leaves a tab alone that %s', async (_, name) => {
    show(['a.ts!'], [name], ['b.ts!']);
    expect((await open()).did).toEqual(['open']);
  });
});

describe('the name of a comparison', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    resetHost();
  });
  const name = vscode.Uri.from({ scheme: 'own', path: '1', query: '' });
  const file: CommitFile = {
    ...{ status: 'modified', path: 'a', oldMode: '100644', newMode: '100644' },
    ...{ oldId: BASE, newId: HEAD },
  };

  it.each([
    ['with a place', { path: 'a' }],
    ['without one', undefined],
  ])('is the resource of its tab %s', async (_, place) => {
    const run = vi.spyOn(vscode.commands, 'executeCommand');
    const span = { base: BASE, head: HEAD };
    await openChanges('Title', WORKTREE, span, [file], place, name);
    expect(run.mock.calls).toHaveLength(1);
    expect(run.mock.calls[0]?.[0]).toBe('_workbench.openMultiDiffEditor');
    expect(run.mock.calls[0]?.[1]).toMatchObject({ multiDiffSourceUri: name });
  });
});
