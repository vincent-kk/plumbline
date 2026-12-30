// filid:contract AC-blame-view-store-moved
import * as fs from 'node:fs';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import { countingRunner } from '@plumbline/tools/src/__tests__/helpers/countingRunner';
import { FakeDocument } from '#vscode/__tests__/helpers/fakeDocument';
import { FakeEditor } from '#vscode/__tests__/helpers/fakeEditor';
import { resetHost, showEditors } from '#vscode/__tests__/helpers/fakeVscode';
import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import {
  createBlameEngine,
  isToBeCommitted,
  isUncommitted,
  readWriteTime,
} from '@plumbline/tools/blame-engine';
import { createMemoryCacheStore } from '@plumbline/tools/src/cache-store/lib/memory/createMemoryCacheStore';
import { createKeyMemory } from '@plumbline/tools/key-memory';
import {
  createRepoLocator,
  readCutCommits,
  readFileMark,
  readHead,
  type RepoChange,
} from '@plumbline/tools/repo';
import { createDocumentStore } from '../lib/documents/createDocumentStore';
import type { DocumentRecord } from '../types/documentRecord';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const REFERENCES: RepoChange = {
  ...{ head: false, refs: true, shallow: false, grafts: false },
  ...{ gone: false, stopped: false },
};
/** One in sight, and as many others as are read at once after `HEAD` moved. */
const NAMES = ['a.txt', 'b.txt', 'c.txt'];
const textOf = (name: string) => `${name}\ntwo\nthree\n`;

describe('open documents when git moved something', () => {
  let repository: TestRepository;
  let documents: FakeDocument[];
  beforeEach(() => {
    repository = TestRepository.create();
    for (const name of NAMES) {
      repository.write(name, textOf(name));
    }
    repository.commit('First');
    documents = NAMES.map(
      (name) =>
        new FakeDocument(path.join(repository.root, name), textOf(name)),
    );
    Object.assign(vscode.workspace, { textDocuments: documents });
    showEditors([new FakeEditor(documents[0]!)]);
  });
  afterEach(() => {
    resetHost();
    repository.dispose();
  });

  /** A store over real git, which a test tells of changes as a watch would. */
  const storeOf = () => {
    const { calls, runner, running } = countingRunner();
    const keys = createKeyMemory(runner);
    const engine = createBlameEngine({
      ...{ runner, keys, store: createMemoryCacheStore() },
      settings: () => ({ detectMovedLines: true, useIgnoreRevsFile: true }),
    });
    const records = new Map<string, DocumentRecord>();
    const drawn: vscode.TextDocument[] = [];
    /** Holds the answers of blames that have read their files, once a test asks for it. */
    const gate = { isShut: false, held: [] as (() => void)[] };
    const blameFile: typeof engine.blameFile = async (...asked) => {
      const answer = await engine.blameFile(...asked);
      if (gate.isShut) {
        await new Promise<void>((done) => gate.held.push(done));
      }
      return answer;
    };
    let hear: (change: RepoChange) => void = () => undefined;
    const store = createDocumentStore(
      {
        engine: { ...engine, blameFile },
        locator: createRepoLocator(runner),
        checkGit: () => runner.version(),
        ...{ maskEra: keys.maskEra, resetKeys: keys.reset, readFileMark },
        ...{ recheckDelayMs: 1e6, log: () => undefined },
        ...{ nowSeconds: () => 0, readWriteTime },
        isToBeCommitted: (...asked) => isToBeCommitted(runner, ...asked),
        readHead: (wt, signal) => readHead(runner, wt, signal),
        readCutCommits,
        watch: (_, on) => {
          hear = on;
          return { check: async () => undefined, dispose: () => undefined };
        },
      },
      records,
      (document) => drawn.push(document),
    );
    const listening = vscode.workspace.onDidChangeTextDocument(
      ({ contentChanges, document }) => store.changed(document, contentChanges),
    );
    const isQuiet = () =>
      running() === 0 &&
      records.size === documents.length &&
      [...records.values()].every(
        ({ blaming, isSettled, requestedAt }) =>
          isSettled && !blaming && requestedAt === undefined,
      );
    return {
      ...{ calls, drawn, gate, records },
      change: (kinds: Partial<RepoChange> = {}) =>
        hear({ ...REFERENCES, ...kinds }),
      recordOf: (at: number) => records.get(documents[at]!.uri.toString()),
      open: async () => {
        for (const document of documents) {
          await store.refresh(document);
        }
        await expect.poll(isQuiet).toBe(true);
      },
      isQuiet,
      /** Which of the lines of a document are of which commit, and which of none. */
      lines: (at: number) =>
        records
          .get(documents[at]!.uri.toString())
          ?.answer?.blame.groups.flatMap(({ commit, count }) =>
            Array<string>(count).fill(isUncommitted(commit) ? '' : commit),
          ),
      dispose: () => {
        listening.dispose();
        store.dispose();
      },
    };
  };

  /** Longer than VS Code waits to tell of a document that was read again, and shorter than any test. */
  const REST_MS = 400;
  const rest = () => new Promise((done) => setTimeout(done, REST_MS));
  /** Runs git, and tells of the references. VS Code has read no file again yet, and does not where the text is the same. */
  const move = async (store: ReturnType<typeof storeOf>, ...args: string[]) => {
    repository.tick();
    repository.run(args);
    store.change();
    await rest();
  };
  /** Has VS Code read again what git changed. */
  const reload = async () => {
    for (const [at, name] of NAMES.entries()) {
      const file = path.join(repository.root, name);
      if (fs.existsSync(file)) {
        await documents[at]?.overwrite(fs.readFileSync(file, 'utf8'));
      }
    }
    await rest();
  };
  /** Expects what a window would find that was opened now with the same texts. */
  const expectAsNew = async (store: ReturnType<typeof storeOf>) => {
    await expect.poll(store.isQuiet).toBe(true);
    const fresh = storeOf();
    await fresh.open();
    const all = NAMES.map((_, at) => fresh.lines(at));
    fresh.dispose();
    expect(NAMES.map((_, at) => store.lines(at))).toEqual(all);
    return all;
  };
  /** Saves another text, which VS Code has read. */
  const save = async (name: string, text: string) => {
    repository.write(name, text);
    await documents[NAMES.indexOf(name)]?.overwrite(text);
  };

  it('keep their tables after a fetch where they are saved as at HEAD, and only the others are read again', async () => {
    await save('c.txt', `${textOf('c.txt')}four\n`);
    const store = storeOf();
    await store.open();
    const answers = NAMES.map((_, at) => store.recordOf(at)?.answer);
    repository.run(['update-ref', 'refs/remotes/origin/main', 'HEAD']);
    store.calls.length = 0;
    store.drawn.length = 0;
    store.change();
    await rest();
    const kept = NAMES.map(
      (_, at) => store.recordOf(at)?.answer === answers[at],
    );
    expect(kept).toEqual([true, true, false]);
    // What is in sight is drawn, since what stands beside the table can depend on the references.
    expect(store.drawn).toEqual([documents[0], documents[2]]);
    const asked = store.calls.map((call) => call.at(-1));
    expect(asked.some((one) => ['a.txt', 'b.txt'].includes(one ?? ''))).toBe(
      false,
    );
    await expectAsNew(store);
    store.dispose();
  });

  it('have no old table when a stash takes edits away and brings them back', async () => {
    await save('b.txt', `${textOf('b.txt')}four\n`);
    const store = storeOf();
    await store.open();
    expect(store.lines(1)?.at(-1)).toBe('');
    await move(store, 'stash', 'push', '-q');
    await expectAsNew(store);
    await reload();
    const [, after] = await expectAsNew(store);
    expect(after).toHaveLength(3);
    await move(store, 'stash', 'pop', '-q');
    await expectAsNew(store);
    await reload();
    const [, back] = await expectAsNew(store);
    expect(back?.at(-1)).toBe('');
    store.dispose();
  });

  it.each([
    [
      'the last commit is written again',
      ['commit', '-q', '--amend', '-m', 'B'],
    ],
    [
      'a commit is taken back and its changes stay',
      ['reset', '-q', '--soft', 'HEAD~1'],
    ],
    [
      'a commit is taken back with its changes',
      ['reset', '-q', '--hard', 'HEAD~1'],
    ],
    [
      'one file is brought back from before',
      ['checkout', '-q', 'HEAD~1', '--', 'c.txt'],
    ],
    ['another branch is switched to', ['switch', '-q', 'other']],
  ])('have the table of now when %s', async (_, args) => {
    repository.run(['branch', 'other']);
    await save('c.txt', `${textOf('c.txt')}four\n`);
    repository.commit('Second');
    const store = storeOf();
    await store.open();
    const before = store.lines(2);
    await move(store, ...args);
    await expectAsNew(store);
    await reload();
    const [, , after] = await expectAsNew(store);
    expect(after).not.toEqual(before);
    store.dispose();
  });

  // git reads more than HEAD for a file that differs from it, and VS Code hears of nothing where the text is the same.
  it('have the table of now when a merge that was not committed is given up and its files stay', async () => {
    repository.run(['switch', '-q', '-c', 'other']);
    await save('b.txt', `${textOf('b.txt')}theirs\n`);
    const theirs = repository.commit('Theirs');
    repository.run(['switch', '-q', 'main']);
    repository.run(['merge', '-q', '--no-commit', '--no-ff', 'other']);
    const store = storeOf();
    await store.open();
    expect(store.lines(1)?.at(-1)).toBe(theirs);
    await move(store, 'reset', '-q');
    const [, after] = await expectAsNew(store);
    expect(after?.at(-1)).toBe('');
    store.dispose();
  });

  it.each([
    ['is taken from the index', ['reset', '-q']],
    ['goes into a stash', ['stash', '-q']],
  ])('have no table of a new file that %s', async (_, args) => {
    const name = 'new.txt';
    repository.write(name, textOf(name));
    repository.run(['add', name]);
    documents[1] = new FakeDocument(
      path.join(repository.root, name),
      textOf(name),
    );
    const store = storeOf();
    await store.open();
    expect(store.lines(1)).toEqual(['', '', '']);
    await move(store, ...args);
    const [, after] = await expectAsNew(store);
    expect(after).toBeUndefined();
    store.dispose();
  });

  describe('when a blame still runs that has read the file', () => {
    /** Two branches with a commit each, of which the other one writes a line of `b.txt`. */
    const branches = async () => {
      repository.run(['switch', '-q', '-c', 'other']);
      await save('b.txt', `${textOf('b.txt')}theirs\n`);
      repository.commit('Theirs');
      repository.run(['switch', '-q', 'main']);
      repository.write('c.txt', textOf('c.txt').replace('two', 'TWO'));
      repository.commit('Ours');
      await reload();
    };
    /** Has every blame wait that a change of the references begins, once it has read its file. */
    const hold = async (store: ReturnType<typeof storeOf>, count: number) => {
      store.gate.isShut = true;
      store.change();
      await expect.poll(() => store.gate.held.length).toBe(count);
      store.gate.isShut = false;
    };
    const release = (store: ReturnType<typeof storeOf>) =>
      store.gate.held.splice(0).forEach((go) => go());

    it('have the table of now after a stash was brought back', async () => {
      await branches();
      await save('b.txt', textOf('b.txt').replace('three', 'THREE'));
      const store = storeOf();
      await store.open();
      repository.tick();
      repository.run(['stash', '-q']);
      repository.run(['commit', '-q', '--allow-empty', '-m', 'Next']);
      await hold(store, NAMES.length);
      repository.run(['stash', 'pop', '-q']);
      store.change();
      await rest();
      release(store);
      const [, after] = await expectAsNew(store);
      expect(after?.at(-1)).toBe('');
      store.dispose();
    });

    it('have the table of now after a merge was given up, which writes no file', async () => {
      await branches();
      const store = storeOf();
      await store.open();
      repository.run(['merge', '-q', '--no-commit', '--no-ff', 'other']);
      await reload();
      // The two that are saved as at HEAD keep their tables.
      await hold(store, 1);
      repository.run(['reset', '-q']);
      store.change();
      await rest();
      release(store);
      const [, after] = await expectAsNew(store);
      expect(after?.at(-1)).toBe('');
      store.dispose();
    });

    it('have the table of now when the file is written only after the references were told of', async () => {
      await branches();
      const store = storeOf();
      await store.open();
      repository.tick();
      repository.run(['commit', '-q', '--allow-empty', '-m', 'Next']);
      await hold(store, NAMES.length);
      store.change();
      await rest();
      // As a rebase does that brings back what it had put aside. VS Code has not read it yet.
      repository.write('b.txt', textOf('b.txt').replace('three', 'THREE'));
      release(store);
      await expect.poll(() => store.lines(1)?.at(-1)).toBe('');
      const [, after] = await expectAsNew(store);
      expect(after?.at(-1)).toBe('');
      store.dispose();
    });

    it('run no other blame after a fetch', async () => {
      const store = storeOf();
      await store.open();
      repository.tick();
      repository.run(['commit', '-q', '--allow-empty', '-m', 'Next']);
      await hold(store, NAMES.length);
      repository.run(['update-ref', 'refs/remotes/origin/main', 'HEAD']);
      store.change();
      await rest();
      store.calls.length = 0;
      release(store);
      await expect.poll(store.isQuiet).toBe(true);
      await rest();
      expect(store.calls.filter(([, command]) => command === 'diff')).toEqual(
        [],
      );
      store.dispose();
    });
  });

  it('have the table of now when edits are carried to another branch before VS Code reads the file again', async () => {
    repository.run(['switch', '-q', '-c', 'other']);
    repository.run(['commit', '-q', '--allow-empty', '-m', 'Theirs']);
    repository.run(['switch', '-q', 'main']);
    await save('b.txt', textOf('b.txt').replace('three', 'THREE'));
    const store = storeOf();
    await store.open();
    await move(store, 'stash', '-q');
    await move(store, 'switch', '-q', 'other');
    await move(store, 'stash', 'pop', '-q');
    const [, after] = await expectAsNew(store);
    expect(after?.at(-1)).toBe('');
    store.dispose();
  });
});
