// filid:contract AC-blame-fetch-moved
import { afterEach, describe, expect, it } from 'vitest';
import type { TestRepository } from '#tools/__tests__/helpers/testRepository';
import { bytes, countedEngine } from './helpers/blameFixture';
import { numbered, partialCloneFixture } from './helpers/partialCloneFixture';

/** Moves `HEAD` to the source's newest commit, leaving the index and the files alone. */
function moveHead(clone: TestRepository): void {
  clone.run(['fetch', '-q', 'origin']);
  clone.run(['reset', '-q', '--soft', 'origin/main']);
}

describe('a partial clone whose HEAD moved to a version it lacks', () => {
  let fixture: ReturnType<typeof partialCloneFixture>;
  afterEach(() => fixture?.dispose());

  it.each([
    ['blob:none', 'trees', false],
    ['tree:0', 'neither trees nor blobs', false],
    ['tree:0', 'trees read since', true],
  ] as const)(
    'defers a %s clone that has %s, and answers the request to fetch',
    async (filter, _has, readsTree) => {
      fixture = partialCloneFixture();
      const { clone, wt } = fixture.clone('partial', filter);
      const { clone: full, wt: fullWt } = fixture.clone('full');
      const file = bytes('big.txt');
      const { engine } = countedEngine();
      expect((await engine.fetchAndBlame(wt, file, clone.head())).ok).toBe(
        true,
      );
      fixture.source.write('big.txt', numbered({ 1: 'longer than it was' }));
      fixture.source.commit('Change the file in the source');
      moveHead(clone);
      moveHead(full);
      if (readsTree) {
        clone.run(['ls-tree', 'HEAD']);
      }

      expect(await engine.blameFile(wt, file, clone.head())).toMatchObject({
        ok: false,
        error: { kind: 'deferred-partial-clone' },
      });
      const fetched = await engine.fetchAndBlame(wt, file, clone.head());
      const expected = await countedEngine().engine.blameFile(
        fullWt,
        file,
        full.head(),
      );
      expect(expected.ok).toBe(true);
      expect(fetched.ok && fetched.value.blame).toEqual(
        expected.ok && expected.value.blame,
      );
    },
  );

  it('defers after a pull of three commits, and answers from then on once fetched', async () => {
    fixture = partialCloneFixture();
    const { clone, wt } = fixture.clone('partial', 'tree:0');
    const file = bytes('big.txt');
    const { engine } = countedEngine();
    expect((await engine.fetchAndBlame(wt, file, clone.head())).ok).toBe(true);
    for (const n of [1, 2, 3]) {
      fixture.source.write(`other-${n}.txt`, `${n}\n`);
      fixture.source.commit(`Add another file ${n}`);
    }
    clone.run(['pull', '-q', '--ff-only']);
    const head = clone.head();
    expect(await engine.blameFile(wt, file, head)).toMatchObject({
      ok: false,
      error: { kind: 'deferred-partial-clone' },
    });
    const table = await fixture.fullTable('big.txt');
    const fetched = await engine.fetchAndBlame(wt, file, head);
    expect(fetched.ok && fetched.value.blame).toEqual(table);
    const again = await engine.blameFile(wt, file, head);
    expect(again.ok && again.value.blame).toEqual(table);
  });
});
