// filid:contract AC-blame-view-both-sides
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
import { gitPath } from '@plumbline/tools/src/__tests__/helpers/gitPath';
import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import {
  createBlameEngine,
  createCommitInfoReader,
  isToBeCommitted,
  readWriteTime,
} from '@plumbline/tools/blame-engine';
import { createMemoryCacheStore } from '@plumbline/tools/src/cache-store/lib/memory/createMemoryCacheStore';
import { createKeyMemory } from '@plumbline/tools/key-memory';
import {
  createRepoLocator,
  readFileMark,
  readHead,
} from '@plumbline/tools/repo';
import { documentStates } from '#vscode/tools/revisions/lib/documents/documentStates';
import { createBlameAlone } from './helpers/createBlameAlone';
import { decoded } from './helpers/hoverValues';
import { gitUri, revisionOf } from './helpers/versionUris';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));
vi.mock('../constants/policy', async (load) => {
  const { patientPolicy } = await import('./helpers/patientPolicy');
  return patientPolicy(await load());
});

const FIRST = 'one\ntwo\nthree\n';
const SECOND = 'one\nTWO\nthree\n';
const THIRD = 'one\nTWO\nTHREE\n';
const UNCOMMITTED = 'You · Not committed yet';
const token = {
  isCancellationRequested: false,
  onCancellationRequested: () => ({ dispose: () => undefined }),
};

describe('both sides of a comparison, with real git', () => {
  let repository: TestRepository;
  let first: string;
  let second: string;
  beforeEach(() => {
    repository = TestRepository.create();
    repository.write('a.txt', FIRST);
    first = repository.commit('First');
    repository.write('a.txt', SECOND);
    second = repository.commit('Second');
  });
  afterEach(() => {
    vi.restoreAllMocks();
    resetHost();
    repository.dispose();
  });

  const pathOf = (name: string) => path.join(repository.root, name);
  /** As git told it to whoever made the address. */
  const gitDir = () => gitPath(path.join(repository.root, '.git'));

  /** Opens documents beside each other; the user is in none of them yet. */
  const open = async (
    ...sides: readonly (readonly [uri: vscode.Uri | string, text: string])[]
  ) => {
    const runner = testRunner();
    const keys = createKeyMemory(runner);
    const register = vi.spyOn(vscode.languages, 'registerHoverProvider');
    const item: Partial<vscode.StatusBarItem> = {
      ...{ show: () => undefined, hide: () => undefined },
      dispose: () => undefined,
    };
    vi.spyOn(vscode.window, 'createStatusBarItem').mockReturnValue(
      item as vscode.StatusBarItem,
    );
    const editors = sides.map(
      ([uri, text]) => new FakeEditor(new FakeDocument(uri, text), 1),
    );
    editors.forEach((editor) => (editor.viewColumn = undefined));
    showEditors(editors);
    Object.assign(vscode.window, { activeTextEditor: undefined });
    const locator = createRepoLocator(runner);
    // Whoever opens one of our comparisons has located its worktree.
    await locator.locate(pathOf('a.txt'));
    const { deps } = fakeDependencies('');
    const blame = createBlameAlone({
      ...deps,
      ...{ locator, readFileMark, readWriteTime, recheckDelayMs: 1e6 },
      isToBeCommitted: (...file) => isToBeCommitted(runner, ...file),
      readHead: (wt, signal) => readHead(runner, wt, signal),
      commits: createCommitInfoReader(runner),
      engine: createBlameEngine({
        ...{ runner, keys, store: createMemoryCacheStore() },
        settings: () => ({ detectMovedLines: true, useIgnoreRevsFile: true }),
      }),
    });
    const told = (at: number) => {
      const uri = editors[at]!.document.uri.toString();
      return blame.snapshot().documents.find((one) => one.uri === uri);
    };
    const enter = (at: number, line = 1) => {
      const editor = editors[at]!;
      Object.assign(vscode.window, { activeTextEditor: editor });
      fire('activeEditor', editor);
      editor.selection = new vscode.Selection(line, 0, line, 0);
      fire('selection', { textEditor: editor });
    };
    return {
      ...{ blame, editors, enter, item, told },
      /** Waits for the text at the end of the line in which the user is on a side. */
      lineEnd: async (at: number, line = 1) => {
        enter(at, line);
        await expect.poll(() => told(at)?.lineEnd).toBe(line);
        return told(at)?.lineEndText;
      },
      hover: async (at: number, line = 1) => {
        const { document } = editors[at]!;
        const end = document.lineAt(line).text.length;
        const shown = await register.mock.calls[0]![1].provideHover(
          ...([document, new vscode.Position(line, end), token] as const),
        );
        const [content] = shown?.contents ?? [];
        return typeof content === 'object' ? decoded(content.value) : undefined;
      },
    };
  };

  it('tell of a file that was changed what each side has', async () => {
    repository.write('a.txt', THIRD);
    const { lineEnd } = await open(
      [gitUri(pathOf('a.txt'), 'HEAD'), SECOND],
      [pathOf('a.txt'), THIRD],
    );
    expect(await lineEnd(0, 1)).toContain('· Second');
    expect(await lineEnd(0, 2)).toContain('· First');
    expect(await lineEnd(1, 1)).toContain('· Second');
    expect(await lineEnd(1, 2)).toContain('· Not committed yet');
  });

  it('tell of a staged line that no commit has it, without a time', async () => {
    repository.write('a.txt', THIRD);
    repository.run(['add', 'a.txt']);
    // What is written later is no part of the index.
    repository.write('a.txt', 'nothing of it\n');
    const { hover, lineEnd } = await open(
      [gitUri(pathOf('a.txt'), 'HEAD'), SECOND],
      [gitUri(pathOf('a.txt'), ''), THIRD],
    );
    expect(await lineEnd(0, 2)).toContain('· First');
    expect(await lineEnd(1, 2)).toBe(UNCOMMITTED);
    const card = await hover(1, 2);
    expect(card).toContain('Not committed yet');
    expect(card).not.toContain(' ago');
    expect(await lineEnd(1, 1)).toContain('· Second');
  });

  it('follow a staged rename to the name of before', async () => {
    repository.run(['mv', 'a.txt', 'b.txt']);
    repository.write('b.txt', THIRD);
    repository.run(['add', 'b.txt']);
    const { lineEnd } = await open([gitUri(pathOf('b.txt'), ''), THIRD]);
    expect(await lineEnd(0, 0)).toContain('· First');
    expect(await lineEnd(0, 1)).toContain('· Second');
    expect(await lineEnd(0, 2)).toBe(UNCOMMITTED);
  });

  it('have no commit for a line of a file that is new in the index', async () => {
    repository.write('new.txt', FIRST);
    repository.run(['add', 'new.txt']);
    const { lineEnd } = await open([gitUri(pathOf('new.txt'), '~'), FIRST]);
    expect(await lineEnd(0, 0)).toBe(UNCOMMITTED);
  });

  it('are blamed at their own commit, also when the file is gone', async () => {
    fs.rmSync(pathOf('a.txt'));
    const { lineEnd, told } = await open(
      [revisionOf(gitDir(), first, 'a.txt'), FIRST],
      [revisionOf(gitDir(), second, 'a.txt'), SECOND],
      [gitUri(pathOf('a.txt'), first), FIRST],
    );
    expect(await lineEnd(0)).toContain('· First');
    expect(await lineEnd(1)).toContain('· Second');
    expect(await lineEnd(2)).toContain('· First');
    // File History begins there.
    expect([0, 1, 2].map((at) => told(at)?.head)).toEqual([
      ...[first, second, first],
    ]);
  });

  it('have a hover before anybody was in them', async () => {
    const { hover, told } = await open([
      ...([revisionOf(gitDir(), first, 'a.txt'), FIRST] as const),
    ]);
    expect(told(0)).toBeUndefined();
    expect(await hover(0)).toContain('First');
  });

  it('change the status bar, and not what others tell of the file', async () => {
    const { blame, item, lineEnd } = await open(
      [revisionOf(gitDir(), first, 'a.txt'), FIRST],
      [pathOf('a.txt'), SECOND],
    );
    await lineEnd(1);
    const ofFile = blame.cursor();
    expect(ofFile).toMatchObject({ line: 1, standing: { commit: second } });
    await lineEnd(0);
    const words = () =>
      typeof item.tooltip === 'object'
        ? decoded(item.tooltip.value)
        : item.tooltip;
    await expect.poll(words).toContain('First');
    expect(blame.cursor()).toEqual(ofFile);
  });

  it('are read once they have their text, when they only said before why they had none', async () => {
    const uri = revisionOf(gitDir(), first, 'a.txt');
    documentStates.setRead(uri, false);
    const { editors, enter, told } = await open([uri, 'not here yet\n']);
    enter(0, 0);
    // The one look that a new window has at its active editor is over then.
    await new Promise((done) => setTimeout(done, 20));
    expect(told(0)).toBeUndefined();
    documentStates.setRead(uri, true);
    await editors[0]!.document.overwrite(FIRST);
    await expect.poll(() => told(0)?.lineEndText).toContain('· First');
  });

  it('compare a line that no commit has with its own document', async () => {
    repository.write('a.txt', THIRD);
    repository.run(['add', 'a.txt']);
    const { blame, editors, lineEnd } = await open([
      ...([gitUri(pathOf('a.txt'), ''), THIRD] as const),
    ]);
    await lineEnd(0, 2);
    const run = vi.spyOn(vscode.commands, 'executeCommand');
    await blame.openPreviousChange(undefined);
    const [, left, right] =
      run.mock.calls.find(([name]) => name === 'vscode.diff') ?? [];
    expect(String(left)).toContain(second);
    expect(right).toBe(editors[0]?.document.uri);
  });

  it('show no bands and no column where one stands alone', async () => {
    const { blame, editors, lineEnd, told } = await open(
      [pathOf('a.txt'), SECOND],
      [revisionOf(gitDir(), first, 'a.txt'), FIRST],
    );
    await lineEnd(0);
    editors.forEach((editor) => (editor.viewColumn = 1));
    blame.toggleFileBlame(undefined);
    await expect.poll(() => told(0)?.fileBlame).toBeDefined();
    await lineEnd(1);
    expect(told(1)?.fileBlame).toBeUndefined();
  });
});
