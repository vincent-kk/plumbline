// filid:contract AC-blame-stream
import * as fs from 'node:fs';
import * as path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { testRunner } from '#core/__tests__/helpers/countingRunner';
import { TestRepository } from '#core/__tests__/helpers/testRepository';
import { createMemoryCacheStore } from '#core/tools/cache-store/lib/memory/createMemoryCacheStore';
import { BLAME_NAMESPACE } from '../constants/blameFormat';
import { encodeEntry } from '../lib/entry/encodeEntry';
import { serializeKey } from '../lib/entry/serializeKey';
import { runBlame } from '../lib/engine/runBlame';
import { blameOptionsFor } from '../lib/options/blameOptionsFor';
import { hashIgnoreRevsFile } from '../lib/options/hashIgnoreRevsFile';
import { bytes, countedEngine, DEFAULT_SETTINGS } from './helpers/blameFixture';

const IGNORE = '.git-blame-ignore-revs';
const FILE = bytes('f.txt');
const numbered = (count: number, edits: Record<number, string> = {}) =>
  Array.from({ length: count }, (_, i) => edits[i + 1] ?? `line ${i + 1}`).join(
    '\n',
  ) + '\n';
/** The file's versions in a history whose incremental output splits a run of lines. */
const SPLIT_HISTORY: readonly (readonly string[])[] = [
  [
    'beta0',
    'alpha1',
    'gamma2',
    'beta3',
    'zeta4',
    'alpha0',
    'beta1',
    'delta2',
    'eta3',
    'gamma4',
    'eps0',
    'zeta1',
    'zeta2',
    'theta3',
  ],
  [
    'beta0',
    'beta3',
    'zeta4',
    'alpha0',
    'beta1',
    'delta2',
    'eta3',
    'alpha1',
    'gamma2',
    'gamma4',
    'eps0',
    'zeta1',
    'zeta2',
    'theta3',
  ],
  [
    'beta0',
    'beta3',
    'zeta4',
    'alpha0',
    'beta1',
    'delta2',
    'eta3',
    'gamma4',
    'eps0',
    'zeta1',
    'zeta2',
    'theta3',
  ],
  [
    'beta0',
    'beta3',
    'alpha0',
    'beta1',
    'delta2',
    'eta3',
    'gamma4',
    'eps0',
    'zeta1',
    'zeta2',
    'theta3',
    'zeta4',
  ],
  [
    'beta0',
    'beta3',
    'alpha0',
    'beta1',
    'delta2',
    'eta3',
    'gamma4',
    'eps0',
    'zeta1',
    'zeta2',
    'theta3',
    'zeta4',
    'zeta4',
  ],
];
const blameCalls = (calls: string[][]) =>
  calls.filter((call) => call[1] === 'blame');

describe('streamed blame', () => {
  let repository: TestRepository;
  afterEach(() => repository?.dispose());

  /** A 40-line file changed by three commits. */
  const seeded = () => {
    repository = TestRepository.create();
    repository.write('f.txt', numbered(40));
    repository.commit('Seed');
    repository.write('f.txt', numbered(40, { 5: 'five', 6: 'six' }));
    const reformat = repository.commit('Reformat');
    repository.write(
      'f.txt',
      numbered(40, { 5: 'five', 6: 'six', 30: 'thirty' }),
    );
    repository.commit('Thirty');
    return { wt: repository.worktree(), head: repository.head(), reformat };
  };
  const porcelain = async () => {
    const wt = repository.worktree();
    const options = blameOptionsFor(
      DEFAULT_SETTINGS,
      hashIgnoreRevsFile(wt.root),
      new Set(),
    );
    const run = await runBlame(
      testRunner(),
      wt,
      FILE,
      repository.head(),
      options,
    );
    if (!run.ok) {
      throw new Error('porcelain blame failed');
    }
    return run.value.blame;
  };

  it('blames a miss once with --incremental and no --porcelain', async () => {
    const { wt, head } = seeded();
    const { engine, calls } = countedEngine();
    const answer = await engine.blameFile(wt, FILE, head);
    expect(answer.ok && answer.value.source).toBe('git');
    const blames = blameCalls(calls);
    expect(blames).toHaveLength(1);
    expect(blames[0]).toContain('--incremental');
    expect(blames[0]).not.toContain('--porcelain');
  });

  it('reports every line once before it answers with the porcelain table', async () => {
    const { wt, head } = seeded();
    const seen: number[] = [];
    let answered = false;
    const answer = await countedEngine().engine.blameFile(
      wt,
      FILE,
      head,
      undefined,
      (groups, lineCount) => {
        expect([answered, lineCount]).toEqual([false, 40]);
        for (const g of groups) {
          for (let line = g.finalLine; line < g.finalLine + g.count; line++) {
            seen.push(line);
          }
        }
      },
    );
    answered = true;
    expect(seen.sort((a, b) => a - b)).toEqual(
      Array.from({ length: 40 }, (_, i) => i + 1),
    );
    expect(answer.ok && answer.value.blame).toEqual(await porcelain());
  });

  it('coalesces split runs, so it stores the bytes of the porcelain table', async () => {
    // A history found by search in which --incremental splits a run that porcelain joins.
    repository = TestRepository.create();
    for (const version of SPLIT_HISTORY) {
      repository.write('f.txt', `${version.join('\n')}\n`);
      repository.commit('step');
    }
    const wt = repository.worktree();
    const store = createMemoryCacheStore();
    let arrived = 0;
    const first = await countedEngine(store).engine.blameFile(
      wt,
      FILE,
      repository.head(),
      undefined,
      (groups) => (arrived += groups.length),
    );
    const table = await porcelain();
    expect(arrived).toBeGreaterThan(table.groups.length);
    const second = await countedEngine(store).engine.blameFile(
      wt,
      FILE,
      repository.head(),
    );
    expect(second.ok && second.value.source).toBe('cache');
    const key = first.ok ? first.value.key : undefined;
    const stored =
      key === undefined
        ? undefined
        : await store.get(BLAME_NAMESPACE, serializeKey(key));
    expect(stored).toEqual(encodeEntry(table, 20));
  });

  it('stores nothing when cancelled after the first groups arrived', async () => {
    const { wt, head } = seeded();
    const store = createMemoryCacheStore();
    const abort = new AbortController();
    const answer = await countedEngine(store).engine.blameFile(
      wt,
      FILE,
      head,
      abort.signal,
      () => abort.abort(),
    );
    expect(answer).toMatchObject({ ok: false, error: { kind: 'cancelled' } });
    expect((await store.stats()).entries).toBe(0);
  });

  it('leaves an applied ignore file to the porcelain run, which stores the marks', async () => {
    const { wt, head, reformat } = seeded();
    fs.writeFileSync(path.join(repository.root, IGNORE), `${reformat}\n`);
    const store = createMemoryCacheStore();
    const { engine, calls } = countedEngine(store);
    const streamed = await engine.blameFile(wt, FILE, head);
    expect(
      streamed.ok && [streamed.value.ignoreFile, streamed.value.pendingStore],
    ).toEqual(['applied', true]);
    expect((await store.stats()).entries).toBe(0);
    const marked = await engine.blameWithMarks(wt, FILE, head);
    expect(marked.ok && marked.value.blame.groups.some((g) => g.ignored)).toBe(
      true,
    );
    expect(marked.ok && marked.value.pendingStore).toBeUndefined();
    expect((await store.stats()).entries).toBe(1);
    expect(
      blameCalls(calls).map((call) => call.includes('--incremental')),
    ).toEqual([true, false]);
  });

  it('streams again without an ignore file git refuses, and stores under the plain key', async () => {
    const { wt, head } = seeded();
    fs.writeFileSync(path.join(repository.root, IGNORE), 'not-a-commit\n');
    const store = createMemoryCacheStore();
    const { engine, calls } = countedEngine(store);
    const answer = await engine.blameFile(wt, FILE, head);
    expect(
      answer.ok && [answer.value.ignoreFile, answer.value.key?.options],
    ).toEqual(['invalid', '-w -M']);
    expect((await store.stats()).entries).toBe(1);
    expect(
      blameCalls(calls).every((call) => call.includes('--incremental')),
    ).toBe(true);
  });

  it('stores nothing when the porcelain run is cancelled', async () => {
    const { wt, head, reformat } = seeded();
    fs.writeFileSync(path.join(repository.root, IGNORE), `${reformat}\n`);
    const store = createMemoryCacheStore();
    const abort = new AbortController();
    abort.abort();
    const marked = await countedEngine(store).engine.blameWithMarks(
      wt,
      FILE,
      head,
      abort.signal,
    );
    expect(marked).toMatchObject({ ok: false, error: { kind: 'cancelled' } });
    expect((await store.stats()).entries).toBe(0);
  });
});
