// filid:contract AC-blame-engine-masks
import { afterEach, describe, expect, it } from 'vitest';
import { TestRepository } from '#core/__tests__/helpers/testRepository';
import { createKeyMemory } from '#core/tools/key-memory';
import { createMemoryCacheStore } from '#core/tools/cache-store/lib/memory/createMemoryCacheStore';
import { testRunner } from '#core/__tests__/helpers/countingRunner';
import { createMaskedBlames } from '../lib/engine/memory/createMaskedBlames';
import { encodeEntry } from '../lib/entry/encodeEntry';
import { serializeKey } from '../lib/entry/serializeKey';
import type { FileBlame } from '../types/fileBlame';
import {
  bytes,
  countedEngine,
  DEFAULT_SETTINGS,
  worktreeOf,
} from './helpers/blameFixture';

const HEAD = 'a'.repeat(40);
const wt = worktreeOf('/repo', '/repo/.git', '/repo/.git');
const table = (name: string) => ({ name }) as unknown as FileBlame;

describe('the tables of masked paths', () => {
  const setUp = () => {
    const keys = createKeyMemory(testRunner());
    const masks = createMaskedBlames(keys);
    const add = (name: string, head = HEAD) =>
      masks.add(wt, bytes(name), head, 'k', table(name), keys.maskEra(wt));
    const find = (name: string, head = HEAD, keyText = 'k') =>
      masks.find(wt, bytes(name), head, keyText);
    const isLost = (name: string, keyText = 'k') =>
      masks.isLost(wt, bytes(name), HEAD, keyText);
    return { add, find, isLost, keys };
  };

  it('are the last sixteen used, and a path without one is told to be blamed again', () => {
    const { add, find, isLost } = setUp();
    for (let at = 0; at < 16; at++) {
      add(`f${at}`);
    }
    expect(find('f0')).toEqual(table('f0'));
    add('f16');
    expect(find('f0')).toEqual(table('f0'));
    expect(find('f1')).toBeUndefined();
    expect(['f0', 'f1', 'f2', 'other'].map((name) => isLost(name))).toEqual([
      ...[false, true, false, false],
    ]);
    // The entry of other options is another one, of which nothing is known.
    expect(isLost('f1', 'other')).toBe(false);
    expect(find('f1', HEAD, 'other')).toBeUndefined();
    expect(isLost('f1')).toBe(true);
    add('f1');
    expect(isLost('f1')).toBe(false);
  });

  it('go once their mask is over, and stay for other options', () => {
    const { add, find, isLost, keys } = setUp();
    add('a');
    expect(find('a', HEAD, 'other')).toBeUndefined();
    expect(isLost('a')).toBe(false);
    expect(find('a')).toEqual(table('a'));
    keys.reset(wt);
    expect(find('a')).toBeUndefined();
    // Another mask of the same path does not bring the table back.
    keys.mask(wt, bytes('a'), HEAD, keys.maskEra(wt));
    expect(find('a')).toBeUndefined();
    expect(isLost('a')).toBe(true);
  });
});

describe('a masked path whose table is gone', () => {
  let repository: TestRepository | undefined;
  afterEach(() => repository?.dispose());

  it('is blamed again, and the shared entry is neither read nor written', async () => {
    repository = TestRepository.create();
    repository.write('f.txt', 'one\n');
    repository.commit('Seed');
    const [at, head, file] = [
      ...[repository.worktree(), repository.head(), bytes('f.txt')],
    ] as const;
    const store = createMemoryCacheStore();
    const { calls, engine, keys } = countedEngine(store);
    const first = await engine.blameFile(at, file, head);
    const key = first.ok ? serializeKey(first.value.key!) : new Uint8Array();
    // An entry that is wrong for this worktree.
    const other = new Uint8Array([1, 2, 3]);
    await store.put('blame', key, other);
    keys.mask(at, file, head, keys.maskEra(at));
    const blames = () => calls.filter((call) => call[1] === 'blame').length;
    const before = blames();
    const again = await engine.blameFile(at, file, head);
    expect(again.ok && again.value.source).toBe('mask');
    expect(again.ok && again.value.blame).toEqual(
      first.ok && first.value.blame,
    );
    expect(again.ok && again.value.key).toEqual(first.ok && first.value.key);
    expect(blames()).toBe(before + 1);
    expect(await store.get('blame', key)).toEqual(other);
    expect(await engine.blameFile(at, file, head)).toMatchObject({
      value: { source: 'mask' },
    });
    expect(blames()).toBe(before + 1);
  });

  it('is blamed again also after it was asked for under other options', async () => {
    repository = TestRepository.create();
    const files = Array.from({ length: 17 }, (_, at) => `f${at}.txt`);
    files.forEach((name) => repository?.write(name, 'one\n'));
    repository.commit('Seed');
    const [at, head] = [repository.worktree(), repository.head()];
    const store = createMemoryCacheStore();
    let detectMovedLines = DEFAULT_SETTINGS.detectMovedLines;
    const { engine } = countedEngine(store, () => ({
      ...DEFAULT_SETTINGS,
      detectMovedLines,
    }));
    const sourceOf = async (name: string) => {
      const answer = await engine.blameFile(at, bytes(name), head);
      return answer.ok && answer.value.source;
    };
    /** Blames a file, puts an entry of other lines in the place of its own, and has that found out. */
    const mask = async (name: string) => {
      const answer = await engine.blameFile(at, bytes(name), head);
      if (answer.ok) {
        const { blame, key } = answer.value;
        const groups = blame.groups.map((group) => ({
          ...group,
          commit: 'b'.repeat(40),
        }));
        const wrong = encodeEntry({ ...blame, groups }, 20);
        await store.put('blame', serializeKey(key!), wrong!);
      }
      expect(await engine.recheck(at, bytes(name), head)).toMatchObject({
        value: true,
      });
    };
    for (const name of files) {
      await mask(name);
    }
    const [first = ''] = files;
    detectMovedLines = !detectMovedLines;
    expect(await sourceOf(first)).toBe('git');
    detectMovedLines = !detectMovedLines;
    expect(await sourceOf(first)).toBe('mask');
  });
});
