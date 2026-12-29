// filid:contract AC-blame-fetch
import * as fs from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { addManyPacks } from '#core/__tests__/helpers/addManyPacks';
import { testRunner } from '#core/__tests__/helpers/countingRunner';
import { createMemoryCacheStore } from '#core/tools/cache-store/lib/memory/createMemoryCacheStore';
import { bytes, countedEngine } from './helpers/blameFixture';
import {
  editRepeatedly,
  numbered,
  partialCloneFixture,
} from './helpers/partialCloneFixture';

describe('fetching for a partial clone', () => {
  let fixture: ReturnType<typeof partialCloneFixture>;
  afterEach(() => fixture?.dispose());

  it('counts each fetch of a lazy blame as one promisor pack', async () => {
    fixture = partialCloneFixture();
    const { clone } = fixture.clone('partial', 'blob:none');
    const before = fixture.promisorPacks(clone);
    const lazy = await testRunner().run({ root: clone.root }, [
      'blame',
      '--porcelain',
      '--',
      'big.txt',
    ]);
    expect(lazy.ok).toBe(true);
    expect(fixture.promisorPacks(clone) - before).toBeGreaterThanOrEqual(2);
  });

  it('fetches what a file needs in one fetch and blames it as a full clone does', async () => {
    fixture = partialCloneFixture();
    const { clone, wt } = fixture.clone('partial', 'blob:none');
    const before = fixture.promisorPacks(clone);
    const answer = await countedEngine().engine.fetchAndBlame(
      wt,
      bytes('big.txt'),
      clone.head(),
    );
    expect(answer.ok && answer.value.source).toBe('git');
    expect(fixture.promisorPacks(clone) - before).toBe(1);
    expect(answer.ok && answer.value.blame).toEqual(
      await fixture.fullTable('big.txt'),
    );
  });

  it('leaves the other packs of the repository as they are', async () => {
    fixture = partialCloneFixture();
    const { clone, wt } = fixture.clone('partial', 'blob:none');
    const look = addManyPacks(clone);
    const answer = await countedEngine().engine.fetchAndBlame(
      wt,
      bytes('big.txt'),
      clone.head(),
    );
    expect(answer.ok).toBe(true);
    expect(look()).toEqual({ lost: 0, isFetched: true, hasGraph: false });
  });

  it('fetches the old path of a file renamed with an edit within two fetches', async () => {
    fixture = partialCloneFixture();
    const { clone, wt } = fixture.clone('partial', 'blob:none');
    const before = fixture.promisorPacks(clone);
    const answer = await countedEngine().engine.fetchAndBlame(
      wt,
      bytes('renamed.txt'),
      clone.head(),
    );
    expect(answer.ok && answer.value.blame).toEqual(
      await fixture.fullTable('renamed.txt'),
    );
    expect(fixture.promisorPacks(clone) - before).toBeLessThanOrEqual(2);
  });

  it.each([[1], [2], [4], [6]])(
    'blames a file edited %i times before a rename with an edit in one request and two fetches',
    async (edits) => {
      fixture = partialCloneFixture((source) => {
        const lines = editRepeatedly(source, 'src/before.txt', edits);
        source.write('unrelated.txt', numbered({ 1: 'also deleted' }));
        source.commit('Add a file the rename commit deletes');
        source.run(['mv', 'src/before.txt', 'after.txt']);
        source.run(['rm', '-q', 'unrelated.txt']);
        source.write(
          'after.txt',
          numbered({ ...lines, 10: 'edited in the rename' }),
        );
        source.commit('Rename with an edit');
      });
      const { clone, wt } = fixture.clone('partial', 'blob:none');
      const before = fixture.promisorPacks(clone);
      const answer = await countedEngine().engine.fetchAndBlame(
        wt,
        bytes('after.txt'),
        clone.head(),
      );
      expect(answer.ok && answer.value.blame).toEqual(
        await fixture.fullTable('after.txt'),
      );
      expect(fixture.promisorPacks(clone) - before).toBe(2);
    },
  );

  it('follows a file through a plain rename and a rename with an edit in one request', async () => {
    fixture = partialCloneFixture((source) => {
      const lines = editRepeatedly(source, 'first.txt', 3);
      source.run(['mv', 'first.txt', 'second.txt']);
      source.commit('Rename only');
      for (const line of [5, 6, 7]) {
        lines[line] = `edit under the second name ${line}`;
        source.write('second.txt', numbered(lines));
        source.commit(`Edit line ${line}`);
      }
      source.run(['mv', 'second.txt', 'third.txt']);
      source.write('third.txt', numbered({ ...lines, 10: 'third' }));
      source.commit('Rename with an edit');
    });
    const { clone, wt } = fixture.clone('partial', 'blob:none');
    const answer = await countedEngine().engine.fetchAndBlame(
      wt,
      bytes('third.txt'),
      clone.head(),
    );
    expect(answer.ok && answer.value.blame).toEqual(
      await fixture.fullTable('third.txt'),
    );
  });

  it('stops with fetch-failed when a fetch brings nothing new', async () => {
    fixture = partialCloneFixture();
    const { clone, wt } = fixture.clone('partial', 'blob:none');
    const inner = testRunner();
    let fetches = 0;
    const { engine } = countedEngine(undefined, undefined, {
      ...inner,
      run: async (at, args, options) => {
        if (args[0] !== 'fetch') {
          return inner.run(at, args, options);
        }
        fetches += 1;
        return { ok: true, value: new Uint8Array() };
      },
    });
    expect(
      await engine.fetchAndBlame(wt, bytes('big.txt'), clone.head()),
    ).toEqual({
      ok: false,
      error: { kind: 'fetch-failed', reason: 'data-not-fetched' },
    });
    expect(fetches).toBeLessThanOrEqual(2);
  });

  it('keeps the path unlocked for later requests, after HEAD moves too, without fetching', async () => {
    fixture = partialCloneFixture();
    const { clone, wt } = fixture.clone('partial', 'blob:none');
    const { engine } = countedEngine();
    expect(await engine.blameFile(wt, bytes('big.txt'), clone.head())).toEqual({
      ok: false,
      error: { kind: 'deferred-partial-clone' },
    });
    await engine.fetchAndBlame(wt, bytes('big.txt'), clone.head());
    const fetched = fixture.promisorPacks(clone);
    const again = await engine.blameFile(wt, bytes('big.txt'), clone.head());
    expect(again.ok && again.value.source).toBe('cache');
    expect(await engine.recheck(wt, bytes('big.txt'), clone.head())).toEqual({
      ok: true,
      value: false,
    });
    const text = fs.readFileSync(`${clone.root}/big.txt`, 'utf8');
    clone.write('big.txt', text.replace('line 10', 'line 10 moved on'));
    clone.commit('Move HEAD with a change to the file');
    const moved = await engine.blameFile(wt, bytes('big.txt'), clone.head());
    expect(moved.ok && moved.value.source).toBe('git');
    expect(fixture.promisorPacks(clone)).toBe(fetched);
  });

  it('reads the cache only after the prefetch, so the recheck that follows can run', async () => {
    fixture = partialCloneFixture();
    const store = createMemoryCacheStore();
    await fixture.fullTable('big.txt', store);
    const { clone, wt } = fixture.clone('partial', 'blob:none');
    const before = fixture.promisorPacks(clone);
    const { engine } = countedEngine(store);
    const answer = await engine.fetchAndBlame(
      wt,
      bytes('big.txt'),
      clone.head(),
    );
    expect(answer.ok && answer.value.source).toBe('cache');
    expect(fixture.promisorPacks(clone) - before).toBe(1);
    expect(await engine.recheck(wt, bytes('big.txt'), clone.head())).toEqual({
      ok: true,
      value: false,
    });
    const again = await engine.blameFile(wt, bytes('big.txt'), clone.head());
    expect(again.ok && again.value.source).toBe('cache');
    expect(
      await engine.recheck(
        wt,
        bytes('big.txt'),
        clone.head(),
        AbortSignal.abort(),
      ),
    ).toEqual({ ok: false, error: { kind: 'cancelled' } });
  });

  it('stores what it fetched and blamed for other clones to read', async () => {
    fixture = partialCloneFixture();
    const store = createMemoryCacheStore();
    const { clone, wt } = fixture.clone('partial', 'blob:none');
    await countedEngine(store).engine.fetchAndBlame(
      wt,
      bytes('big.txt'),
      clone.head(),
    );
    const { wt: fullWt, clone: full } = fixture.clone('full');
    const shared = await countedEngine(store).engine.blameFile(
      fullWt,
      bytes('big.txt'),
      full.head(),
    );
    expect(shared.ok && shared.value.source).toBe('cache');
  });

  it('keeps the path locked when the fetch fails', async () => {
    fixture = partialCloneFixture();
    const { clone, wt } = fixture.clone('partial', 'blob:none');
    fs.renameSync(fixture.source.root, `${fixture.source.root}-gone`);
    try {
      const { engine } = countedEngine();
      const answer = await engine.fetchAndBlame(
        wt,
        bytes('big.txt'),
        clone.head(),
      );
      expect(answer).toMatchObject({
        ok: false,
        error: { kind: 'fetch-failed' },
      });
      expect(
        await engine.blameFile(wt, bytes('big.txt'), clone.head()),
      ).toEqual({
        ok: false,
        error: { kind: 'deferred-partial-clone' },
      });
    } finally {
      fs.renameSync(`${fixture.source.root}-gone`, fixture.source.root);
    }
  });

  it('keeps the path locked when the blame after the fetch fails', async () => {
    fixture = partialCloneFixture();
    const { clone, wt } = fixture.clone('partial', 'blob:none');
    const inner = testRunner();
    const { engine, calls } = countedEngine(undefined, undefined, {
      ...inner,
      run: async (at, args, options) =>
        args[0] === 'blame'
          ? { ok: false, error: { kind: 'killed', signal: 'SIGKILL' } }
          : inner.run(at, args, options),
    });
    const file = bytes('big.txt');
    const answer = await engine.fetchAndBlame(wt, file, clone.head());
    expect(answer).toMatchObject({ error: { kind: 'killed' } });
    const started = calls.length;
    expect(await engine.blameFile(wt, file, clone.head())).toEqual({
      ok: false,
      error: { kind: 'deferred-partial-clone' },
    });
    expect(calls).toHaveLength(started);
  });

  it('blames a tree:0 clone with the fetches its blame makes', async () => {
    fixture = partialCloneFixture();
    const { clone, wt } = fixture.clone('trees', 'tree:0');
    const answer = await countedEngine().engine.fetchAndBlame(
      wt,
      bytes('big.txt'),
      clone.head(),
    );
    expect(answer.ok && answer.value.blame).toEqual(
      await fixture.fullTable('big.txt'),
    );
    expect(answer.ok && answer.value.key).toBeDefined();
  });
});
