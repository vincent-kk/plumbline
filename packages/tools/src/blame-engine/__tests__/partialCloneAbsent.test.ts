// filid:contract AC-blame-fetch-absent
import * as fs from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { testRunner } from '#tools/__tests__/helpers/countingRunner';
import { bytes, countedEngine } from './helpers/blameFixture';
import { dropObject } from './helpers/dropObject';
import { partialCloneFixture } from './helpers/partialCloneFixture';

const failure = (kind: string) => ({ ok: false, error: { kind } });

describe('a request to fetch that has nothing to bring', () => {
  let fixture: ReturnType<typeof partialCloneFixture>;
  afterEach(() => fixture?.dispose());

  it.each([
    ['blob:none', 'new.txt'],
    ['blob:none', 'folder/new.txt'],
    ['blob:none', 'big.txt'],
    ['tree:0', 'new.txt'],
    ['tree:0', 'folder/new.txt'],
    ['tree:0', 'big.txt'],
  ] as const)(
    'ends for good in a %s clone for %s, which HEAD does not have',
    async (filter, name) => {
      fixture = partialCloneFixture((source) => {
        source.run(['rm', '-q', 'big.txt']);
        source.commit('Delete the file');
      });
      const { clone, wt } = fixture.clone('partial', filter);
      clone.write(name, 'left on disk\n');
      const { engine } = countedEngine();
      const file = bytes(name);
      const head = clone.head();
      expect(await engine.blameFile(wt, file, head)).toEqual(
        failure('deferred-partial-clone'),
      );
      expect(await engine.fetchAndBlame(wt, file, head)).toEqual(
        failure('not-blameable'),
      );
      const text = Buffer.from('unsaved\n');
      for (const answer of [
        await engine.blameFile(wt, file, head),
        await engine.blameWithMarks(wt, file, head),
        await engine.blameContents(wt, file, text),
      ]) {
        // An untracked file has no key in a full clone either; neither kind shows a text.
        expect(['not-blameable', 'no-key']).toContain(
          !answer.ok && answer.error.kind,
        );
      }
      clone.commit('Add the file');
      const added = await engine.blameFile(wt, file, clone.head());
      expect(added.ok && added.value.blame.lineCount).toBe(1);
    },
  );

  it('ends for good for a file that is not on disk either', async () => {
    fixture = partialCloneFixture();
    const { clone, wt } = fixture.clone('partial', 'blob:none');
    const { engine } = countedEngine();
    const file = bytes('folder/gone.txt');
    expect(await engine.fetchAndBlame(wt, file, clone.head())).toEqual(
      failure('not-blameable'),
    );
    const answer = await engine.blameFile(wt, file, clone.head());
    expect(!answer.ok && answer.error.kind).not.toBe('deferred-partial-clone');
  });

  it('is a failed fetch when git misses data of a file HEAD has, and names none', async () => {
    fixture = partialCloneFixture();
    const { clone, wt } = fixture.clone('partial', 'blob:none');
    const inner = testRunner();
    const { engine } = countedEngine(undefined, undefined, {
      ...inner,
      run: async (at, args, options) =>
        args[0] === 'blame'
          ? { ok: false, error: { kind: 'data-not-fetched', stderr: 'fatal' } }
          : inner.run(at, args, options),
    });
    const file = bytes('big.txt');
    expect(await engine.fetchAndBlame(wt, file, clone.head())).toEqual({
      ok: false,
      error: { kind: 'fetch-failed', reason: 'data-not-fetched' },
    });
    expect(await engine.blameFile(wt, file, clone.head())).toEqual(
      failure('deferred-partial-clone'),
    );
  });

  it.each([
    ['tree:0', undefined],
    ['blob:none', 'HEAD^{tree}'],
  ] as const)(
    'is a failed fetch in a %s clone without trees when the remote is gone',
    async (filter, lost) => {
      fixture = partialCloneFixture();
      const { clone, wt } = fixture.clone('partial', filter);
      if (lost !== undefined) {
        dropObject(clone, clone.text(['rev-parse', lost]), true);
      }
      const { root } = fixture.source;
      fs.renameSync(root, `${root}-gone`);
      try {
        const { engine } = countedEngine();
        const file = bytes('big.txt');
        const head = clone.head();
        expect(await engine.fetchAndBlame(wt, file, head)).toEqual({
          ok: false,
          error: { kind: 'fetch-failed', reason: 'fatal' },
        });
        expect(await engine.blameFile(wt, file, head)).toEqual(
          failure('deferred-partial-clone'),
        );
      } finally {
        fs.renameSync(`${root}-gone`, root);
      }
    },
  );
});
