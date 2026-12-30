import * as fs from 'node:fs';
import * as path from 'node:path';
import { performance } from 'node:perf_hooks';
import * as vscode from 'vscode';
import { createDocumentStore } from '#vscode/features/blame/lib/documents/createDocumentStore';
import type { DocumentRecord } from '#vscode/features/blame/types/documentRecord';
import { FakeDocument } from '#vscode/__tests__/helpers/fakeDocument';
import { isToBeCommitted, readWriteTime } from '@plumbline/tools/blame-engine';
import { createMemoryCacheStore } from '@plumbline/tools/src/cache-store/lib/memory/createMemoryCacheStore';
import {
  readCutCommits,
  readFileMark,
  readHead,
  type RepoChange,
} from '@plumbline/tools/repo';
import type { MeasuredCopy } from './copyRepository';
import { startEngine } from './startEngine';

/**
 * Opens files as documents of a window, over real git.
 * @param files - Relative to the root of the copy.
 */
export function openStore(copy: MeasuredCopy, files: readonly string[]) {
  const window = startEngine(copy, createMemoryCacheStore());
  const { calls, engine, keys, locator, runner } = window;
  /** What was done since it was set to nothing, and when the last of it ended. */
  const done = { heads: 0, blames: 0, last: 0 };
  let hear: (change: RepoChange) => void = () => undefined;
  const documents = files.map((file) => {
    const at = path.join(copy.root, file);
    return new FakeDocument(at, fs.readFileSync(at, 'utf8'));
  });
  Object.assign(vscode.workspace, { textDocuments: documents });
  const records = new Map<string, DocumentRecord>();
  const store = createDocumentStore(
    {
      checkGit: () => runner.version(),
      ...{ locator, log: () => undefined, recheckDelayMs: 1e9 },
      maskEra: keys.maskEra,
      ...{ resetKeys: keys.reset, readFileMark, readWriteTime },
      readCutCommits,
      nowSeconds: () => Date.now() / 1000,
      isToBeCommitted: (...asked) => isToBeCommitted(runner, ...asked),
      readHead: (wt, signal) => {
        done.heads += 1;
        return readHead(runner, wt, signal).finally(() => {
          done.last = performance.now();
        });
      },
      engine: {
        ...engine,
        blameFile: (...asked) => {
          done.blames += 1;
          return engine.blameFile(...asked).finally(() => {
            done.last = performance.now();
          });
        },
      },
      watch: (_, on) => {
        hear = on;
        return { check: async () => undefined, dispose: () => undefined };
      },
    },
    records,
    () => undefined,
  );
  return {
    ...{ calls, documents, done, records, store },
    change: (change: RepoChange) => hear(change),
  };
}
