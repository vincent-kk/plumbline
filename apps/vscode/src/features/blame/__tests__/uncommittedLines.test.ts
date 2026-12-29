// filid:contract AC-blame-view-uncommitted
import * as fs from 'node:fs';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import { testRunner } from '@plumbline/tools/src/__tests__/helpers/countingRunner';
import { fakeDependencies } from '#vscode/__tests__/helpers/fakeDependencies';
import { FakeDocument } from '#vscode/__tests__/helpers/fakeDocument';
import { FakeEditor } from '#vscode/__tests__/helpers/fakeEditor';
import {
  fire,
  resetHost,
  showEditors,
} from '#vscode/__tests__/helpers/fakeVscode';
import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import { authorFigure } from '#vscode/tools/author-pictures';
import {
  createBlameEngine,
  createCommitInfoReader,
  isToBeCommitted,
  readWriteTime,
} from '@plumbline/tools/blame-engine';
import { readLineDiff } from '@plumbline/tools/blame-engine/history';
import { createMemoryCacheStore } from '@plumbline/tools/src/cache-store/lib/memory/createMemoryCacheStore';
import { createKeyMemory } from '@plumbline/tools/key-memory';
import { fakePullRequests } from '#vscode/tools/pull-words/__tests__/helpers/fakePullRequests';
import {
  createRepoLocator,
  readFileMark,
  readHead,
  type RepoChange,
} from '@plumbline/tools/repo';
import { createBlameAlone } from './helpers/createBlameAlone';
import { decoded, seen } from './helpers/hoverValues';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));
vi.mock('../constants/policy', async (load) => {
  const { patientPolicy } = await import('./helpers/patientPolicy');
  return patientPolicy(await load());
});

const NOW = 1_800_000_000;
const MINUTE = 60;
/** Two commits of the user, of which one has a picture. */
const OWN = 'c'.repeat(40);
const OTHER = 'd'.repeat(40);
const FIRST = 'one\ntwo\nthree\n';
const CHANGED = 'one\nTWO\nthree\n';
const TEXT = 'You, 10 minutes ago · Not committed yet';
const MOVED: RepoChange = {
  ...{ head: true, refs: true, shallow: false, grafts: false },
  ...{ gone: false, stopped: false },
};
const token = {
  isCancellationRequested: false,
  onCancellationRequested: () => ({ dispose: () => undefined }),
};

describe('lines that are not committed, with real git', () => {
  let repository: TestRepository;
  beforeEach(() => {
    repository = TestRepository.create();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    resetHost();
    repository.dispose();
  });

  const fileOf = (name: string) => path.join(repository.root, name);
  /** Writes a file as it was ten minutes ago. */
  const write = (name: string, text: string) => {
    repository.write(name, text);
    fs.utimesSync(fileOf(name), NOW, NOW - 10 * MINUTE);
  };

  /** The blame of one shown document, whose answers all come from git and the disk. */
  const open = async (name: string, text: string, line = 1) => {
    const runner = testRunner();
    const keys = createKeyMemory(runner);
    const register = vi.spyOn(vscode.languages, 'registerHoverProvider');
    const pulls = fakePullRequests();
    pulls.pictures.set(OTHER, authorFigure()).set(OWN, 'data:own-picture');
    const { deps } = fakeDependencies('');
    const document = new FakeDocument(fileOf(name), text);
    const editor = new FakeEditor(document, line);
    Object.assign(vscode.workspace, { textDocuments: [document] });
    showEditors([editor]);
    const item: Partial<vscode.StatusBarItem> = {
      ...{ hide: () => undefined, dispose: () => undefined },
    };
    vi.spyOn(vscode.window, 'createStatusBarItem').mockReturnValue(
      item as vscode.StatusBarItem,
    );
    let hear: (change: RepoChange) => void = () => undefined;
    const time = vi.fn(readWriteTime);
    const asked = vi.fn(isToBeCommitted);
    const setting = { showAuthorPicture: true };
    const clock = { now: NOW };
    const blame = createBlameAlone({
      ...deps,
      ...{ readFileMark, readWriteTime: time, recheckDelayMs: 1e6 },
      isToBeCommitted: (...file) => asked(runner, ...file),
      nowSeconds: () => clock.now,
      ownCommits: () => [OTHER, OWN],
      pullRequests: pulls.pullRequests,
      hoverSettings: () => setting,
      locator: createRepoLocator(runner),
      readHead: (wt, signal) => readHead(runner, wt, signal),
      watch: (_, on) => {
        hear = on;
        return { check: async () => undefined, dispose: () => undefined };
      },
      commits: createCommitInfoReader(runner),
      engine: createBlameEngine({
        ...{ runner, keys, store: createMemoryCacheStore() },
        settings: () => ({ detectMovedLines: true, useIgnoreRevsFile: true }),
      }),
      history: {
        ...deps.history,
        readLineDiff: (wt, origin, signal) =>
          readLineDiff(runner, wt, origin, { signal }),
      },
    });
    const counts = () => blame.snapshot().refreshes;
    const settled = (count: number) =>
      expect.poll(() => counts().settled).toBeGreaterThanOrEqual(count);
    await settled(1);
    const move = async (to: number) => {
      editor.selection = new vscode.Selection(to, 0, to, 0);
      fire('selection', { textEditor: editor });
      await new Promise((done) => setTimeout(done, 0));
    };
    const lineEnd = () => blame.snapshot().documents[0]?.lineEndText;
    const hover = async (at = line) => {
      await move(at);
      const { text: whole } = document.lineAt(at);
      const shown = await register.mock.calls[0]![1].provideHover(
        document,
        new vscode.Position(at, whole.length),
        token,
      );
      const [content] = shown?.contents ?? [];
      return typeof content === 'object' ? content.value : undefined;
    };
    return {
      ...{ asked, blame, clock, document, hover, lineEnd, move, setting, time },
      settled: () => settled(counts().settled + 1),
      gitMoved: () => hear(MOVED),
      /** The card over the item of the status bar, once it is made; its words alone before. */
      tooltip: () =>
        typeof item.tooltip === 'object' ? seen(item.tooltip.value) : '',
      state: () => blame.standInOf(String(document.uri)),
      rows: async (at?: number) =>
        seen((await hover(at)) ?? '')
          .split('\n')
          .map((row) => row.trim()),
    };
  };

  /** A committed file whose second line was changed since. */
  const openChanged = async () => {
    write('a.txt', FIRST);
    repository.commit('First');
    write('a.txt', CHANGED);
    return open('a.txt', CHANGED);
  };

  it('tell who, when and what, and what stood there before', async () => {
    const { blame, hover, lineEnd, rows, setting } = await openChanged();
    expect(lineEnd()).toBe(TEXT);
    const shown = await rows();
    expect(shown).toEqual([
      expect.stringMatching(
        /^\(picture\) Ann \(You\) \(calendar\) \*10 minutes ago \(.+\)\*$/,
      ),
      'Not committed yet',
      '(git-compare) (history)',
      '---',
      ...['```diff', '- two', '+ TWO', '```'],
    ]);
    const card = decoded((await hover()) ?? '');
    expect(card).toContain('title="When the file was last changed"');
    expect(card).toContain('data:own-picture');
    setting.showAuthorPicture = false;
    expect((await rows())[0]).toMatch(/^Ann \(You\) /);
    blame.dispose();
  });

  it('are compared with the file as HEAD has it, also under another name', async () => {
    write('old.txt', FIRST);
    const head = repository.commit('First');
    repository.run(['mv', 'old.txt', 'a.txt']);
    write('a.txt', CHANGED);
    const { blame, document } = await open('a.txt', CHANGED);
    const run = vi.spyOn(vscode.commands, 'executeCommand');
    const link = { uri: String(document.uri), line: 1 };
    await blame.openPreviousChange({ ...link, commit: '0'.repeat(40) });
    const [, left, right, title, options] =
      run.mock.calls.find(([name]) => name === 'vscode.diff') ?? [];
    expect(left).toMatchObject({
      path: `${repository.root}/old.txt`,
      query: expect.stringContaining(head),
    });
    expect(right).toBe(document.uri);
    expect(title).toBe(`a.txt (${head.slice(0, 7)} ↔ Not committed yet)`);
    expect(options).toMatchObject({ selection: { start: { line: 1 } } });
    blame.dispose();
  });

  it('are of now while the file has unsaved edits, and no line of it is compared', async () => {
    const { blame, clock, document, lineEnd, move, rows, settled } =
      await openChanged();
    await document.type('x', [2, 0]);
    await move(2);
    expect(lineEnd()).toBe('You, just now · Not committed yet');
    expect(await rows(2)).not.toContain('```diff');
    // However long they are left unsaved.
    clock.now = NOW + 5 * MINUTE;
    await move(1);
    expect(lineEnd()).toBe('You, just now · Not committed yet');
    clock.now = NOW;
    // The time of before the edit must not come back until the file was read again.
    fs.writeFileSync(fileOf('a.txt'), document.getText());
    fs.utimesSync(fileOf('a.txt'), NOW, NOW - 2 * MINUTE);
    const done = settled();
    await document.save();
    expect(lineEnd()).not.toContain('10 minutes');
    await done;
    await expect.poll(lineEnd).toBe('You, 2 minutes ago · Not committed yet');
    blame.dispose();
  });

  it('read the time of the file with a refresh, and not when the cursor moves', async () => {
    const { blame, lineEnd, move, time } = await openChanged();
    expect(time).toHaveBeenCalledTimes(1);
    for (const line of [0, 1, 2, 1]) {
      await move(line);
    }
    expect(lineEnd()).toBe(TEXT);
    expect(time).toHaveBeenCalledTimes(1);
    blame.dispose();
  });

  it.each([
    ['is not tracked', false],
    ['is only staged', true],
  ])(
    'are all lines of a file that %s, with no tool that needs a history',
    async (_, isStaged) => {
      repository.write('other.txt', 'one\n');
      repository.commit('First');
      write('new.txt', FIRST);
      if (isStaged) {
        repository.run(['add', 'new.txt']);
      }
      const { blame, lineEnd, move, rows } = await open('new.txt', FIRST);
      for (const line of [0, 1, 2]) {
        await move(line);
        expect(lineEnd()).toBe(TEXT);
        expect(blame.cursor()?.standing).toEqual({ kind: 'uncommitted' });
        expect(await rows(line)).toEqual([
          expect.stringMatching(/^\(picture\) Ann \(You\) /),
          'Not committed yet',
        ]);
      }
      // git counts no line after the last line break.
      await move(3);
      expect(lineEnd()).toBeUndefined();
      expect(blame.cursor()?.standing.kind).toBe('without');
      blame.dispose();
    },
  );

  it('are of now in a new file with unsaved edits, and stay while it is saved', async () => {
    repository.write('other.txt', 'one\n');
    repository.commit('First');
    write('new.txt', FIRST);
    const { blame, document, lineEnd, settled } = await open('new.txt', FIRST);
    await document.type('x\n', [0, 0]);
    expect(lineEnd()).toBe('You, just now · Not committed yet');
    fs.writeFileSync(fileOf('new.txt'), document.getText());
    const done = settled();
    await document.save();
    expect(lineEnd()).toBe('You, just now · Not committed yet');
    await done;
    blame.dispose();
  });

  it.each([
    [
      'that git ignores',
      'ignored.txt',
      { '.gitignore': 'ignored.txt\n' },
      true,
    ],
    ['of HEAD that is gone from the disk', 'gone.txt', {}, false],
  ])('are none of a file %s', async (_, name, others, isThere) => {
    for (const [other, text] of Object.entries(others)) {
      repository.write(other, text);
    }
    if (!isThere) {
      repository.write(name, FIRST);
    }
    repository.write('other.txt', 'one\n');
    repository.commit('First');
    if (isThere) {
      write(name, FIRST);
    } else {
      fs.rmSync(fileOf(name));
    }
    const { blame, hover, lineEnd, state } = await open(name, FIRST);
    expect(lineEnd()).toBeUndefined();
    expect(await hover()).toBeUndefined();
    expect(state()).toEqual({
      kind: 'note',
      text: 'git has no history of this file',
    });
    blame.dispose();
  });

  it('are none of a file outside of a repository, about which git is not asked', async () => {
    const outside = repository.sibling('outside.txt');
    fs.writeFileSync(outside, FIRST);
    const { asked, blame, hover, lineEnd } = await open(
      '../outside.txt',
      FIRST,
    );
    expect(lineEnd()).toBeUndefined();
    expect(await hover()).toBeUndefined();
    expect(asked).not.toHaveBeenCalled();
    blame.dispose();
  });

  it.each([
    ['the first of the repository', false],
    ['one after others', true],
  ])(
    'have the ordinary blame after the commit of a new file, %s',
    async (_, hasOthers) => {
      if (hasOthers) {
        repository.write('other.txt', 'one\n');
        repository.commit('First');
      }
      write('new.txt', FIRST);
      const { blame, gitMoved, lineEnd, state } = await open('new.txt', FIRST);
      expect(lineEnd()).toBe(TEXT);
      expect(state()).toEqual({ kind: 'note', text: 'Not committed yet' });
      repository.commit('Add the file');
      gitMoved();
      await expect.poll(lineEnd).toMatch(/ago · Add the file$/);
      blame.dispose();
    },
  );

  it.each([
    ['a changed line', 'a.txt', '(git-compare) (history)'],
    ['a line of a new file', 'new.txt', undefined],
  ])(
    'have their card over the status bar as well, for %s',
    async (_, name, tools) => {
      write('a.txt', FIRST);
      repository.commit('First');
      write(name, CHANGED);
      const { blame, tooltip } = await open(name, CHANGED);
      await expect
        .poll(tooltip)
        .toMatch(/^\(picture\) Ann \(You\) .*10 minutes ago/);
      const [, title, shown] = tooltip().split('\n');
      expect([title, shown]).toEqual(['Not committed yet', tools]);
      blame.dispose();
    },
  );

  it('leave whole-file blame as it is for a new file, which has none', async () => {
    repository.write('other.txt', 'one\n');
    repository.commit('First');
    write('new.txt', FIRST);
    const { blame } = await open('new.txt', FIRST);
    const tell = vi.spyOn(vscode.window, 'showInformationMessage');
    blame.toggleFileBlame();
    expect(tell.mock.calls).toEqual([['git has no history of this file']]);
    blame.dispose();
  });
});
