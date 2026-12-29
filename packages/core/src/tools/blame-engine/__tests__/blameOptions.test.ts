// filid:contract AC-blame-options
import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { testRunner } from '#core/__tests__/helpers/countingRunner';
import { TestRepository } from '#core/__tests__/helpers/testRepository';
import { createMemoryCacheStore } from '#core/tools/cache-store/lib/memory/createMemoryCacheStore';
import { encodeEntry } from '../lib/entry/encodeEntry';
import { beforeBlame } from './helpers/beforeBlame';
import { serializeKey } from '../lib/entry/serializeKey';
import type { BlameSettings } from '../types/blameSettings';
import type { FileBlame } from '../types/fileBlame';
import { bytes, countedEngine, DEFAULT_SETTINGS } from './helpers/blameFixture';

const IGNORE = '.git-blame-ignore-revs';
const groupOf = (blame: FileBlame, line: number) =>
  blame.groups.find((g) => line >= g.finalLine && line < g.finalLine + g.count);
const blameArgs = (calls: string[][]) =>
  calls.filter((call) => call[1] === 'blame').map((call) => call.slice(1));
const unreachable = (): never => {
  throw new Error('no key');
};
const sha256 = (text: string) =>
  crypto.createHash('sha256').update(text).digest('hex');

describe('blame options and the ignore file', () => {
  let repository: TestRepository;
  afterEach(() => repository?.dispose());

  /** f.txt: a seed commit, then a reformat that changes line 2 and adds line 5. */
  const seeded = () => {
    repository = TestRepository.create();
    repository.write('f.txt', 'one\ntwo\nthree\nfour\n');
    const seed = repository.commit('Seed');
    repository.write('f.txt', 'one\nTWO\nthree\nfour\nfive\n');
    const reformat = repository.commit('Reformat');
    return { seed, reformat, wt: repository.worktree(), head: reformat };
  };

  it('uses -w -M by default and -w alone when moved-line detection is off, in separate entries', async () => {
    const { wt, head } = seeded();
    let settings: BlameSettings = DEFAULT_SETTINGS;
    const { engine, calls } = countedEngine(undefined, () => settings);
    const moved = await engine.blameFile(wt, bytes('f.txt'), head);
    settings = { ...DEFAULT_SETTINGS, detectMovedLines: false };
    const plain = await engine.blameFile(wt, bytes('f.txt'), head);
    settings = DEFAULT_SETTINGS;
    const again = await engine.blameFile(wt, bytes('f.txt'), head);
    expect(
      [moved, plain, again].map(
        (a) => a.ok && [a.value.source, a.value.key?.options],
      ),
    ).toEqual([
      ['git', '-w -M'],
      ['git', '-w'],
      ['cache', '-w -M'],
    ]);
    expect(blameArgs(calls).map((args) => args.includes('-M'))).toEqual([
      true,
      false,
    ]);
  });

  it('passes the repository ignore file, keys its hash and gives the reformatted line to the earlier commit', async () => {
    const { wt, head, seed, reformat } = seeded();
    repository.write(IGNORE, `${reformat}\n`);
    const { engine, calls } = countedEngine();
    const answer = await engine.blameFile(wt, bytes('f.txt'), head);
    expect(answer.ok && answer.value.ignoreFile).toBe('applied');
    expect(answer.ok && answer.value.key?.options).toBe(
      `-w -M --ignore-revs-file=sha256:${sha256(`${reformat}\n`)}`,
    );
    expect(answer.ok && groupOf(answer.value.blame, 2)?.commit).toBe(seed);
    expect(blameArgs(calls)[0]).toEqual(
      expect.arrayContaining(['--ignore-revs-file', IGNORE]),
    );
  });

  it('reads the ignored and unblamable marks that real git writes', async () => {
    const { wt, head, reformat } = seeded();
    repository.write(IGNORE, `${reformat}\n`);
    const { engine } = countedEngine();
    const answer = await engine.blameWithMarks(wt, bytes('f.txt'), head);
    expect(
      answer.ok &&
        [2, 3, 5].map((line) => {
          const group = groupOf(answer.value.blame, line);
          return [group?.ignored, group?.unblamable];
        }),
    ).toEqual([
      [true, undefined],
      [undefined, undefined],
      [undefined, true],
    ]);
  });

  it('passes no ignore file when the setting is off or the file does not exist', async () => {
    const { wt, head, reformat } = seeded();
    repository.write(IGNORE, `${reformat}\n`);
    const off = countedEngine(undefined, () => ({
      ...DEFAULT_SETTINGS,
      useIgnoreRevsFile: false,
    }));
    const unused = await off.engine.blameFile(wt, bytes('f.txt'), head);
    fs.rmSync(path.join(repository.root, IGNORE));
    const on = countedEngine();
    const missing = await on.engine.blameFile(wt, bytes('f.txt'), head);
    for (const answer of [unused, missing]) {
      expect(
        answer.ok && [
          answer.value.ignoreFile,
          answer.value.key?.options,
          groupOf(answer.value.blame, 2)?.commit,
        ],
      ).toEqual([undefined, '-w -M', reformat]);
    }
    expect([...off.calls, ...on.calls].flat()).not.toContain(
      '--ignore-revs-file',
    );
  });

  it('blames again without an ignore file git refuses, keys that blame without the hash, and tries the file once', async () => {
    const { wt, reformat } = seeded();
    repository.write('g.txt', 'g\n');
    repository.commit('Add g');
    const top = repository.head();
    repository.write(IGNORE, 'not-a-commit\n');
    const store = createMemoryCacheStore();
    const { engine, calls } = countedEngine(store);
    const first = await engine.blameFile(wt, bytes('f.txt'), top);
    const second = await engine.blameFile(wt, bytes('g.txt'), top);
    for (const answer of [first, second]) {
      expect(
        answer.ok && [answer.value.ignoreFile, answer.value.key?.options],
      ).toEqual(['invalid', '-w -M']);
    }
    expect(first.ok && groupOf(first.value.blame, 2)?.commit).toBe(reformat);
    expect(
      blameArgs(calls).map((args) => args.includes('--ignore-revs-file')),
    ).toEqual([true, false, false]);
    const off = countedEngine(store, () => ({
      ...DEFAULT_SETTINGS,
      useIgnoreRevsFile: false,
    }));
    const shared = await off.engine.blameFile(wt, bytes('f.txt'), top);
    expect(shared.ok && shared.value.source).toBe('cache');
  });

  it('does not mask a cached answer when the recheck had to drop the ignore file', async () => {
    const { wt, head, seed } = seeded();
    repository.write(IGNORE, 'not-a-commit\n');
    const store = createMemoryCacheStore();
    const { engine, keys } = countedEngine(store);
    const applied = `-w -M --ignore-revs-file=sha256:${sha256('not-a-commit\n')}`;
    const key = await keys.keyFor(wt, bytes('f.txt'), head, applied);
    const other: FileBlame = {
      lineCount: 5,
      groups: [{ commit: seed, origLine: 1, finalLine: 1, count: 5 }],
    };
    await store.put(
      'blame',
      serializeKey(key.ok ? key.value : unreachable()),
      encodeEntry(other, 20)!,
    );
    expect(await engine.recheck(wt, bytes('f.txt'), head)).toEqual({
      ok: true,
      value: false,
    });
    expect(keys.isMasked(wt, bytes('f.txt'), head)).toBe(false);
  });

  it('answers but stores nothing when the ignore file changes during the porcelain blame', async () => {
    const { wt, head, reformat, seed } = seeded();
    const file = path.join(repository.root, IGNORE);
    fs.writeFileSync(file, `${reformat}\n`);
    const changing = beforeBlame(testRunner(), () =>
      fs.writeFileSync(file, `${seed}\n`),
    );
    const store = createMemoryCacheStore();
    const { engine } = countedEngine(store, undefined, changing);
    const answer = await engine.blameWithMarks(wt, bytes('f.txt'), head);
    expect(answer.ok && answer.value.source).toBe('git');
    expect((await store.stats()).entries).toBe(0);
  });

  it('tells the ignore file use on a cache hit and a working tree blame, and rechecks with the same options', async () => {
    const { wt, head, seed, reformat } = seeded();
    repository.write(IGNORE, `${reformat}\n`);
    const store = createMemoryCacheStore();
    const first = countedEngine(store).engine;
    await first.blameFile(wt, bytes('f.txt'), head);
    await first.blameWithMarks(wt, bytes('f.txt'), head);
    const { engine, calls } = countedEngine(store);
    const cached = await engine.blameFile(wt, bytes('f.txt'), head);
    expect(cached.ok && [cached.value.source, cached.value.ignoreFile]).toEqual(
      ['cache', 'applied'],
    );
    expect(await engine.recheck(wt, bytes('f.txt'), head)).toEqual({
      ok: true,
      value: false,
    });
    expect(blameArgs(calls).at(-1)).toEqual(
      expect.arrayContaining(['--ignore-revs-file', IGNORE]),
    );
    repository.write('f.txt', 'one\nTWO\nthree\nfour\nfive\nsix\n');
    const edited = await engine.blameFile(wt, bytes('f.txt'), head);
    expect(
      edited.ok && [
        edited.value.source,
        edited.value.ignoreFile,
        groupOf(edited.value.blame, 2)?.commit,
      ],
    ).toEqual(['working-tree', 'applied', seed]);
  });

  it('remembers as refused only the file content git refused', async () => {
    const { wt, head, reformat } = seeded();
    repository.write('g.txt', 'g\n');
    repository.commit('Add g');
    const top = repository.head();
    const file = path.join(repository.root, IGNORE);
    fs.writeFileSync(file, `${reformat}\n`);
    const inner = testRunner();
    let broken = false;
    const breaking = beforeBlame(inner, () => {
      if (!broken) {
        broken = true;
        fs.writeFileSync(file, 'not-a-commit\n');
      }
    });
    const { engine } = countedEngine(undefined, undefined, breaking);
    const first = await engine.blameFile(wt, bytes('f.txt'), top);
    expect(first.ok && first.value.ignoreFile).toBe('invalid');
    fs.writeFileSync(file, `${reformat}\n`);
    const second = await engine.blameFile(wt, bytes('g.txt'), top);
    expect(second.ok && second.value.ignoreFile).toBe('applied');
    void head;
  });

  it('blames again without an ignore file that git cannot open during the run', async () => {
    const { wt, head, reformat } = seeded();
    const file = path.join(repository.root, IGNORE);
    fs.writeFileSync(file, `${reformat}\n`);
    const inner = testRunner();
    const vanishing = beforeBlame(inner, () => {
      if (fs.existsSync(file)) {
        fs.rmSync(file);
      }
    });
    const { engine } = countedEngine(undefined, undefined, vanishing);
    const answer = await engine.blameFile(wt, bytes('f.txt'), head);
    expect(answer.ok && answer.value.ignoreFile).toBe('invalid');
  });
});
