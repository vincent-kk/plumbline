// filid:contract AC-blame-engine
import * as fs from 'node:fs';
import * as path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  countingRunner,
  testRunner,
} from '#core/__tests__/helpers/countingRunner';
import { TestRepository } from '#core/__tests__/helpers/testRepository';
import { createMemoryCacheStore } from '#core/tools/cache-store/lib/memory/createMemoryCacheStore';
import type { GitRunner } from '#core/tools/git';
import { createKeyMemory } from '#core/tools/key-memory';
import { createBlameEngine } from '../lib/engine/createBlameEngine';
import { runBlame } from '../lib/engine/runBlame';
import { beforeBlame } from './helpers/beforeBlame';
import { blameOptionsFor } from '../lib/options/blameOptionsFor';
import { serializeKey } from '../lib/entry/serializeKey';
import type { FileBlame } from '../types/fileBlame';
import {
  bytes,
  countedEngine,
  DEFAULT_SETTINGS,
  worktreeOf,
} from './helpers/blameFixture';

const lineCommit = (blame: FileBlame, line: number) =>
  blame.groups.find((g) => line >= g.finalLine && line < g.finalLine + g.count)
    ?.commit;
const numbered = (count: number, edits: Record<number, string> = {}) =>
  Array.from(
    { length: count },
    (_, i) => edits[i + 1] ?? `line ${i + 1} original`,
  ).join('\n') + '\n';
const blameCalls = (calls: string[][]) =>
  calls.filter((call) => call[1] === 'blame').length;

describe('createBlameEngine on real git', () => {
  let repository: TestRepository;
  afterEach(() => repository?.dispose());

  const seeded = () => {
    repository = TestRepository.create();
    repository.write('f.txt', numbered(5));
    repository.commit('Seed the file');
    repository.write('f.txt', numbered(5, { 3: 'line 3 changed' }));
    repository.commit('Change line three');
    return repository;
  };

  it('runs blame and stores on a miss, and answers a second engine from the cache', async () => {
    const repo = seeded();
    const store = createMemoryCacheStore();
    const first = countedEngine(store);
    const answer = await first.engine.blameFile(
      repo.worktree(),
      bytes('f.txt'),
      repo.head(),
    );
    expect(answer.ok && answer.value.source).toBe('git');
    expect(await store.stats()).toMatchObject({ entries: 1 });
    const second = countedEngine(store);
    const again = await second.engine.blameFile(
      repo.worktree(),
      bytes('f.txt'),
      repo.head(),
    );
    expect(again.ok && again.value.source).toBe('cache');
    expect(again.ok && again.value.blame).toEqual(
      answer.ok && answer.value.blame,
    );
    expect(blameCalls(second.calls)).toBe(0);
  });

  it('compares the file and looks for its last change at the same time, and tells first why the file cannot be compared', async () => {
    const repo = seeded();
    const { runner } = countingRunner();
    const begun: string[] = [];
    const answers = new Map<string, () => void>();
    const failure = { kind: 'killed', signal: 'KILL' } as const;
    const keys = createKeyMemory(runner);
    const engine = createBlameEngine({
      ...{ keys, store: createMemoryCacheStore() },
      settings: () => DEFAULT_SETTINGS,
      runner: {
        ...runner,
        run: (_, [name = '']) => {
          begun.push(String(name));
          return new Promise((done) =>
            answers.set(String(name), () =>
              done({ ok: false, error: failure }),
            ),
          );
        },
      },
    });
    let unneeded: AbortSignal | undefined;
    vi.spyOn(keys, 'keyFor').mockImplementation((...asked) => {
      begun.push('key');
      unneeded = asked[4];
      return new Promise((_, fail) =>
        answers.set('key', () => fail(new Error('EMFILE'))),
      );
    });
    const answer = engine.blameFile(
      repo.worktree(),
      bytes('f.txt'),
      repo.head(),
    );
    await new Promise(setImmediate);
    // With one place for git the comparison has it first.
    expect([begun, unneeded?.aborted]).toEqual([['diff', 'key'], false]);
    answers.get('key')?.();
    await new Promise(setImmediate);
    answers.get('diff')?.();
    expect(await answer).toEqual({ ok: false, error: failure });
    expect(unneeded?.aborted).toBe(true);
  });

  it('stores no author or committer name or mail, and no summary', async () => {
    const repo = seeded();
    const { engine, store } = countedEngine();
    const answer = await engine.blameFile(
      repo.worktree(),
      bytes('f.txt'),
      repo.head(),
    );
    const entry =
      answer.ok && answer.value.key
        ? await store.get('blame', serializeKey(answer.value.key))
        : undefined;
    expect(entry).toBeDefined();
    const text = Buffer.from(entry!).toString('latin1');
    for (const secret of [
      'Synthetic Author',
      'author@example.invalid',
      'Synthetic Committer',
      'committer@example.invalid',
      'Seed the file',
      'Change line three',
    ]) {
      expect(text.includes(secret), secret).toBe(false);
    }
  });

  it('gives line n the commit of blame -L n,n and keeps the path before a rename', async () => {
    repository = TestRepository.create();
    repository.write('a.txt', numbered(10));
    repository.commit('A');
    repository.write('a.txt', numbered(10, { 3: 'B three', 4: 'B four' }));
    repository.commit('B');
    repository.run(['mv', 'a.txt', 'b.txt']);
    repository.write(
      'b.txt',
      numbered(10, { 1: 'C one', 3: 'B three', 4: 'B four', 10: 'C ten' }),
    );
    repository.commit('C');
    const { engine } = countedEngine();
    const answer = await engine.blameFile(
      repository.worktree(),
      bytes('b.txt'),
      repository.head(),
    );
    expect(answer.ok).toBe(true);
    const blame = answer.ok ? answer.value.blame : { lineCount: 0, groups: [] };
    for (let line = 1; line <= 10; line++) {
      const single = repository.text([
        'blame',
        '--porcelain',
        '-w',
        '-M',
        '-L',
        `${line},${line}`,
        'HEAD',
        '--',
        'b.txt',
      ]);
      expect(lineCommit(blame, line), `line ${line}`).toBe(
        single.split(' ')[0],
      );
    }
    for (let line = 1; line <= 10; line++) {
      const single = repository.text([
        'blame',
        '--porcelain',
        '-w',
        '-M',
        '-L',
        `${line},${line}`,
        'HEAD',
        '--',
        'b.txt',
      ]);
      const previous = /^previous ([0-9a-f]{40}) /m.exec(single)?.[1];
      const group = blame.groups.find(
        (g) => line >= g.finalLine && line < g.finalLine + g.count,
      );
      expect(group?.previousCommit, `previous of line ${line}`).toBe(previous);
    }
    const old = blame.groups.find(
      (g) => g.finalLine <= 5 && 5 < g.finalLine + g.count,
    );
    expect(Buffer.from(old?.origPath ?? []).toString()).toBe('a.txt');
  });

  /**
   * The counterexample of card `km-3`: a merge whose only change to `F.txt` is its mode,
   * so the merge and the older commit `x1` share a key but blame line 8 differently.
   */
  const modeOnlyMerge = () => {
    repository = TestRepository.create();
    const repo = repository;
    repo.write('F.txt', numbered(40));
    repo.commit('base');
    repo.run(['checkout', '-q', '-b', 'x']);
    fs.chmodSync(path.join(repo.root, 'F.txt'), 0o755);
    repo.run(['update-index', '--chmod=+x', 'F.txt']);
    const x1 = repo.commit('x chmod +x F');
    repo.run(['checkout', '-q', 'main']);
    repo.write('F.txt', numbered(40, { 8: 'line 8 changed' }));
    repo.commit('main changes 8');
    repo.write('F.txt', numbered(40));
    const revert = repo.commit('main reverts 8');
    repo.tick();
    repo.run(['merge', '-q', '--no-ff', '-m', 'merge x', 'x']);
    const merge = repo.head();
    repo.run(['worktree', 'add', '-q', '--detach', repo.sibling('at-x1'), x1]);
    const wtMerge = repo.worktree();
    const wtX1 = worktreeOf(
      repo.sibling('at-x1'),
      path.join(repo.root, '.git/worktrees/at-x1'),
      path.join(repo.root, '.git'),
    );
    return { repo, x1, revert, merge, wtMerge, wtX1 };
  };

  it('masks the mode-only merge counterexample in its worktree and leaves the shared entry', async () => {
    const { x1, revert, merge, wtMerge, wtX1 } = modeOnlyMerge();
    let settings = DEFAULT_SETTINGS;
    const { engine, store } = countedEngine(undefined, () => settings);
    const atX1 = await engine.blameFile(wtX1, bytes('F.txt'), x1);
    const cachedAtMerge = await engine.blameFile(
      wtMerge,
      bytes('F.txt'),
      merge,
    );
    expect([
      atX1.ok && atX1.value.source,
      cachedAtMerge.ok && cachedAtMerge.value.source,
    ]).toEqual(['git', 'cache']);
    const key = atX1.ok ? serializeKey(atX1.value.key!) : new Uint8Array();
    const sharedBefore = await store.get('blame', key);
    expect(await engine.recheck(wtMerge, bytes('F.txt'), merge)).toEqual({
      ok: true,
      value: true,
    });
    const masked = await engine.blameFile(wtMerge, bytes('F.txt'), merge);
    expect(masked.ok && masked.value.source).toBe('mask');
    expect(masked.ok && lineCommit(masked.value.blame, 8)).toBe(revert);
    expect(await store.get('blame', key)).toEqual(sharedBefore);
    settings = { ...DEFAULT_SETTINGS, detectMovedLines: false };
    const otherOptions = await engine.blameFile(wtMerge, bytes('F.txt'), merge);
    expect(otherOptions.ok && otherOptions.value.source).toBe('git');
    settings = DEFAULT_SETTINGS;
    const otherWorktree = await engine.blameFile(wtX1, bytes('F.txt'), x1);
    expect(otherWorktree.ok && otherWorktree.value.source).toBe('cache');
    expect(await engine.recheck(wtX1, bytes('F.txt'), x1)).toEqual({
      ok: true,
      value: false,
    });
  });

  it('does not answer with a masked table once the grafts file changed', async () => {
    const { repo, x1, merge, wtMerge, wtX1 } = modeOnlyMerge();
    const { engine } = countedEngine();
    await engine.blameFile(wtX1, bytes('F.txt'), x1);
    await engine.recheck(wtMerge, bytes('F.txt'), merge);
    const masked = await engine.blameFile(wtMerge, bytes('F.txt'), merge);
    expect(masked.ok && masked.value.source).toBe('mask');
    const grafts = path.join(repo.root, '.git/info/grafts');
    fs.mkdirSync(path.dirname(grafts), { recursive: true });
    fs.writeFileSync(grafts, `${merge}\n`);
    const after = await engine.blameFile(wtMerge, bytes('F.txt'), merge);
    expect(after.ok && after.value.source).toBe('git');
    expect(after.ok && lineCommit(after.value.blame, 8)).toBe(merge);
  });

  it('adds no mask from a recheck that a reset overtook', async () => {
    const { x1, merge, wtMerge, wtX1 } = modeOnlyMerge();
    const store = createMemoryCacheStore();
    await countedEngine(store).engine.blameFile(wtX1, bytes('F.txt'), x1);
    const late = countedEngine(
      store,
      undefined,
      beforeBlame(testRunner(), () => late.keys.reset(wtMerge)),
    );
    expect(await late.engine.recheck(wtMerge, bytes('F.txt'), merge)).toEqual({
      ok: true,
      value: false,
    });
    expect(late.keys.isMasked(wtMerge, bytes('F.txt'), merge)).toBe(false);
  });

  it('defers a partial clone without starting git', async () => {
    const repo = seeded();
    const { engine, calls } = countedEngine();
    const answer = await engine.blameFile(
      { ...repo.worktree(), partialClone: true },
      bytes('f.txt'),
      repo.head(),
    );
    expect(answer).toEqual({
      ok: false,
      error: { kind: 'deferred-partial-clone' },
    });
    expect(
      await engine.blameWithMarks(
        { ...repo.worktree(), partialClone: true },
        bytes('f.txt'),
        repo.head(),
      ),
    ).toEqual(answer);
    expect(calls).toHaveLength(0);
  });

  it('blames a saved file that differs from HEAD in the working tree and stores nothing', async () => {
    const repo = seeded();
    repo.write(
      'f.txt',
      numbered(5, { 3: 'line 3 changed', 5: 'saved, not committed' }),
    );
    const { engine, store } = countedEngine();
    const answer = await engine.blameFile(
      repo.worktree(),
      bytes('f.txt'),
      repo.head(),
    );
    expect(answer.ok && answer.value.source).toBe('working-tree');
    expect(answer.ok && lineCommit(answer.value.blame, 5)).toBe('0'.repeat(40));
    expect(await store.stats()).toEqual({ entries: 0, bytes: 0 });
  });

  it('looks for no key any more once the file differs from HEAD', async () => {
    const repo = seeded();
    repo.write('new.txt', '1\n');
    repo.run(['add', 'new.txt']);
    const { runner } = countingRunner();
    /** Those that look for a last change, which end only by their signal, as in a long history. */
    const walks: AbortSignal[] = [];
    const engine = createBlameEngine({
      ...{ store: createMemoryCacheStore(), settings: () => DEFAULT_SETTINGS },
      ...{
        runner: {
          ...runner,
          // The comparison ends only once the key is looked for.
          run: async (wt, args, options) => {
            if (args[0] === 'diff') {
              const begun = walks.length;
              await expect.poll(() => walks.length).toBeGreaterThan(begun);
            }
            return runner.run(wt, args, options);
          },
        },
        keys: createKeyMemory({
          ...runner,
          run: (wt, args, options = {}) => {
            const { signal } = options;
            if (args[0] !== 'rev-list' || signal === undefined) {
              return runner.run(wt, args, options);
            }
            walks.push(signal);
            return new Promise((done) => {
              const end = () =>
                done({ ok: false, error: { kind: 'cancelled' } });
              signal.addEventListener('abort', end);
            });
          },
        }),
      },
    });
    const answer = await engine.blameFile(
      repo.worktree(),
      bytes('new.txt'),
      repo.head(),
    );
    expect(answer.ok && answer.value.blame.groups).toHaveLength(1);
    expect(walks.map(({ aborted }) => aborted)).toEqual([true]);
    // The user who leaves the file ends both.
    const left = new AbortController();
    const leaving = engine.blameFile(
      repo.worktree(),
      bytes('f.txt'),
      repo.head(),
      left.signal,
    );
    await expect.poll(() => walks.at(-1)?.aborted).toBe(false);
    left.abort();
    expect((await leaving).ok).toBe(false);
    expect(walks.at(-1)?.aborted).toBe(true);
  });

  it('has no key for an untracked file, cannot blame a submodule link, and shows a staged new file as uncommitted', async () => {
    const repo = seeded();
    const source = repo.adopt('source');
    fs.mkdirSync(source.root);
    source.run(['init', '-q', '-b', 'main']);
    source.write('s.txt', 's\n');
    source.commit('source');
    repo.run([
      '-c',
      'protocol.file.allow=always',
      'submodule',
      'add',
      '-q',
      source.root,
      'sub',
    ]);
    repo.commit('add submodule');
    repo.write('loose.txt', 'loose\n');
    repo.write('staged.txt', 'staged\n');
    repo.run(['add', 'staged.txt']);
    const { engine } = countedEngine();
    const wt = repo.worktree();
    expect(await engine.blameFile(wt, bytes('loose.txt'), repo.head())).toEqual(
      { ok: false, error: { kind: 'no-key' } },
    );
    // Renamed and staged: the lines are of the commits that made them under the old name.
    const before = repo.text(['log', '-1', '--format=%H', '--', 'f.txt']);
    repo.run(['mv', 'f.txt', 'g.txt']);
    const moved = await engine.blameFile(wt, bytes('g.txt'), repo.head());
    expect(moved.ok && moved.value.blame.groups).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ commit: before, origPath: bytes('f.txt') }),
      ]),
    );
    repo.run(['mv', 'g.txt', 'f.txt']);
    // Deleted while its editor is open.
    fs.rmSync(`${repo.root}/f.txt`);
    expect(await engine.blameFile(wt, bytes('f.txt'), repo.head())).toEqual({
      ...{ ok: false, error: { kind: 'not-blameable' } },
    });
    // Nobody can open it as a text, so it is told like any other object that is no file.
    expect(await engine.blameFile(wt, bytes('sub'), repo.head())).toMatchObject(
      { ok: false, error: { kind: 'fatal' } },
    );
    const staged = await engine.blameFile(wt, bytes('staged.txt'), repo.head());
    expect(staged.ok && staged.value.source).toBe('working-tree');
    expect(staged.ok && lineCommit(staged.value.blame, 1)).toBe('0'.repeat(40));
  });

  it('answers but stores nothing when the grafts file changes during the blame', async () => {
    const repo = seeded();
    const grafts = path.join(repo.root, '.git', 'info', 'grafts');
    const inner = testRunner();
    const grafting = beforeBlame(inner, () => {
      fs.mkdirSync(path.dirname(grafts), { recursive: true });
      fs.writeFileSync(grafts, `${repo.head()}\n`);
    });
    const store = createMemoryCacheStore();
    const answer = await countedEngine(
      store,
      undefined,
      grafting,
    ).engine.blameFile(repo.worktree(), bytes('f.txt'), repo.head());
    expect(answer.ok && answer.value.source).toBe('git');
    expect((await store.stats()).entries).toBe(0);
  });
});

const PLAIN = blameOptionsFor(DEFAULT_SETTINGS, undefined, new Set());

describe('runBlame in a partial clone', () => {
  it('reads "no such path" from a fetch-disabled run as data not fetched yet', async () => {
    const refusing: GitRunner = {
      version: async () => ({ ok: true, value: '2.56.1' }),
      run: async () => ({
        ok: false,
        error: {
          kind: 'fatal',
          code: 128,
          stderr: "fatal: no such path 'f.txt' in HEAD",
        },
      }),
      runPathFiltered: async () => ({
        ok: false,
        error: { kind: 'cancelled' },
      }),
      stream: () => ({
        [Symbol.asyncIterator]: () => ({
          next: async () => ({ done: true, value: undefined }),
        }),
      }),
    };
    const wt = worktreeOf('/nowhere', '/nowhere/.git');
    const head = 'a'.repeat(40);
    expect(
      await runBlame(
        refusing,
        { ...wt, partialClone: true },
        bytes('f.txt'),
        head,
        PLAIN,
      ),
    ).toEqual({
      ok: false,
      error: { kind: 'deferred-partial-clone' },
    });
    expect(await runBlame(refusing, wt, bytes('f.txt'), head, PLAIN)).toEqual({
      ok: false,
      error: { kind: 'not-blameable' },
    });
  });
});
