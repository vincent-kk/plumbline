import * as path from 'node:path';
import {
  createBlameEngine,
  createCommitInfoReader,
} from '@plumbline/core/tools/blame-engine';
import type { CacheStore } from '@plumbline/core/tools/cache-store';
import { createYouReader } from '#vscode/tools/commit-facts';
import { createGitRunner, type Result } from '@plumbline/core/tools/git';
import { createKeyMemory } from '@plumbline/core/tools/key-memory';
import { createRepoLocator, readUser } from '@plumbline/core/tools/repo';
import type { MeasuredCopy } from './copyRepository';

/** Gives what a read found, or fails. */
export function valueOf<T, E>(read: Result<T, E>): T {
  if (!read.ok) {
    throw new Error(JSON.stringify(read.error));
  }
  return read.value;
}

/**
 * Starts the engine as a new window does, which knows nothing yet.
 * @param store - What the cache on the disk holds.
 * @returns It, and how many calls of git have ended.
 */
export function startEngine(
  { environment, root }: MeasuredCopy,
  store: CacheStore,
) {
  let calls = 0;
  const runner = createGitRunner({
    ...{ environment, processorCount: 8 },
    onRunEnd: () => {
      calls += 1;
    },
  });
  const keys = createKeyMemory(runner);
  const locator = createRepoLocator(runner);
  const engine = createBlameEngine({
    ...{ runner, keys, store },
    settings: () => ({ detectMovedLines: true, useIgnoreRevsFile: true }),
  });
  const commits = createYouReader(createCommitInfoReader(runner), (wt) =>
    readUser(runner, wt),
  );
  return {
    ...{ runner, keys, locator, engine, commits },
    calls: () => calls,
    locate: async (file: string) => {
      const located = valueOf(await locator.locate(path.join(root, file)));
      if (located === undefined) {
        throw new Error('a file is in no repository');
      }
      return located;
    },
  };
}
