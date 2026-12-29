// filid:contract AC-graph-data-watched-reads
import * as fs from 'node:fs';
import * as path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { testRunner } from '@plumbline/tools/src/__tests__/helpers/countingRunner';
import type { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import {
  heardBy,
  HEARING_LIMIT,
} from '@plumbline/tools/src/repo/__tests__/helpers/hearing';
import { observe } from '@plumbline/tools/src/repo/__tests__/helpers/observe';
import { seedUnheard } from '@plumbline/tools/src/repo/__tests__/helpers/seedUnheard';
import { readGraphChanges } from '../lib/changes/readGraphChanges';

describe('a read of the graph in a watched repository', HEARING_LIMIT, () => {
  let repository: TestRepository | undefined;
  let watch: Awaited<ReturnType<typeof observe>> | undefined;
  const cleanUp = () => {
    watch?.dispose();
    repository?.dispose();
    watch = repository = undefined;
  };
  afterEach(cleanUp);

  it(
    'wakes no watch, for it leaves the index as it is',
    heardBy(cleanUp)(async () => {
      const repo = (repository = seedUnheard());
      const own = (watch = await observe(repo.worktree()));
      const index = path.join(repo.root, '.git/index');
      const before = fs.statSync(index);
      // git would note the new time in the index, if it may.
      fs.utimesSync(path.join(repo.root, 'a.txt'), 1, 1);
      await readGraphChanges(testRunner(), repo.worktree());
      // The proof that needs no event: git writes another file and puts it in the place of this one.
      const { ino, mtimeMs } = fs.statSync(index);
      expect([ino, mtimeMs]).toEqual([before.ino, before.mtimeMs]);
      fs.writeFileSync(path.join(repo.root, '.git/later'), '');
      expect(await own.told('later')).toEqual([]);
      expect(own.index.writes).toBe(0);
    }),
  );
});
