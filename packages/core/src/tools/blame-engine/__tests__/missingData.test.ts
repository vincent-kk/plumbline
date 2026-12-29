// filid:contract AC-blame-missing-data
import * as fs from 'node:fs';
import * as path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { CacheStore } from '#core/tools/cache-store';
import { createMemoryCacheStore } from '#core/tools/cache-store/lib/memory/createMemoryCacheStore';
import { bytes, countedEngine } from './helpers/blameFixture';
import { dropObject } from './helpers/dropObject';
import {
  editRepeatedly,
  partialCloneFixture,
} from './helpers/partialCloneFixture';

const FILE = 'dir/deep.txt';

/** The objects a cell loses, by the revision that names them. */
const LOST = {
  'root tree': 'HEAD^{tree}',
  subtree: 'HEAD:dir',
  'blob at HEAD': `HEAD:${FILE}`,
  'older blob': `HEAD~1:${FILE}`,
} as const;

describe('an object the repository lacks', () => {
  let fixture: ReturnType<typeof partialCloneFixture>;
  afterEach(() => fixture?.dispose());

  it.each([
    ['full', 'root tree'],
    ['full', 'subtree'],
    ['full', 'blob at HEAD'],
    ['full', 'older blob'],
    ['blob:none', 'root tree'],
    ['blob:none', 'subtree'],
    ['blob:none', 'blob at HEAD'],
    ['blob:none', 'older blob'],
    ['tree:0', 'root tree'],
    ['tree:0', 'subtree'],
    ['tree:0', 'blob at HEAD'],
    ['tree:0', 'older blob'],
  ] as const)(
    'in a %s clone, the %s, is never a raw error of git',
    async (kind, lost) => {
      fixture = partialCloneFixture((source) => {
        editRepeatedly(source, FILE, 3);
      });
      const isPartial = kind !== 'full';
      const { clone, wt } = fixture.clone(
        'clone',
        isPartial ? kind : undefined,
      );
      const table = await fixture.fullTable(FILE);
      const inner = createMemoryCacheStore();
      let isCold = false;
      const store: CacheStore = {
        ...inner,
        get: async (...key) => (isCold ? undefined : inner.get(...key)),
      };
      const { engine, keys } = countedEngine(store);
      const file = bytes(FILE);
      const head = clone.head();
      expect((await engine.fetchAndBlame(wt, file, head)).ok).toBe(true);

      const id = fixture.source.text(['rev-parse', LOST[lost]]);
      dropObject(clone, id, isPartial);
      const failure = {
        ok: false,
        error: {
          kind: isPartial
            ? 'deferred-partial-clone'
            : lost === 'subtree'
              ? // git says of some calls that the path is not there, and of others that it cannot be read.
                expect.stringMatching(/^(?:fatal|not-blameable)$/)
              : 'fatal',
        },
      };
      const request = async <T>(run: () => Promise<T>, cold = true) => {
        keys.reset(wt);
        isCold = cold;
        return run();
      };
      const saved = fs.readFileSync(path.join(clone.root, FILE), 'utf8');
      isCold = true;
      const withKnownKey = await engine.blameFile(wt, file, head);
      const text = Buffer.from(saved.replace('line 10', 'not saved'));
      for (const answer of [
        withKnownKey,
        await request(() => engine.blameFile(wt, file, head)),
        await request(() => engine.blameWithMarks(wt, file, head)),
        await request(() => engine.blameContents(wt, file, text)),
        await request(() => engine.recheck(wt, file, head), false),
      ]) {
        expect(answer).toMatchObject(failure);
      }

      if (isPartial) {
        const fetched = await request(() =>
          engine.fetchAndBlame(wt, file, head),
        );
        expect(fetched.ok && fetched.value.blame).toEqual(table);
        const again = await request(() => engine.blameFile(wt, file, head));
        expect(again.ok && again.value.blame).toEqual(table);
      }
    },
  );
});
