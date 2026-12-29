import type { CacheStore } from '#core/tools/cache-store';
import type { GitRunner } from '#core/tools/git';
import type { KeyMemory } from '#core/tools/key-memory';
import type { BlameSettings } from '../../types/blameSettings';
import type { BlameEngine, CommitBlame } from '../../types/fileBlame';
import { isSavedAsHead } from './isSavedAsHead';
import { createIgnoreFileMemory } from './memory/createIgnoreFileMemory';
import { createMaskedBlames } from './memory/createMaskedBlames';
import { createUnlockedPaths } from './memory/createUnlockedPaths';
import { blameContents } from './requests/blameContents';
import { blameFile } from './requests/blameFile';
import { blameWithMarks } from './requests/blameWithMarks';
import type { EngineContext } from './requests/engineContext';
import { fetchAndBlame } from './requests/fetchAndBlame';
import { recheck } from './requests/recheck';
import { endDeferral } from './requests/utils/endDeferral';

/** The engine's collaborators. */
export interface BlameEngineOptions {
  readonly runner: GitRunner;
  readonly keys: KeyMemory;
  readonly store: CacheStore;
  /** Read at every request, so a changed setting applies to the next answer. */
  readonly settings: () => BlameSettings;
  /**
   * Whether every file of a partial clone waits for `fetchAndBlame`; so it does without this. A program that answers once passes
   * `false` and gets an answer where nothing is missing. No blame fetches by itself either way.
   */
  readonly defersPartialClones?: boolean;
}

/** The requests that are answered for the file on the disk and for a file at a commit alike. */
const requestsOf = (context: EngineContext): CommitBlame => ({
  blameFile: async (wt, path, head, signal, onProgress) =>
    endDeferral(
      context,
      wt,
      path,
      head,
      await blameFile(context, wt, path, head, signal, onProgress),
      signal,
    ),
  blameWithMarks: async (wt, path, head, signal) =>
    endDeferral(
      context,
      wt,
      path,
      head,
      await blameWithMarks(context, wt, path, head, signal),
      signal,
    ),
  fetchAndBlame: (wt, path, head, signal) =>
    fetchAndBlame(context, wt, path, head, signal),
});

/**
 * Creates the blame engine. Unless `defersPartialClones` is `false`, a partial clone defers every blame until the user's
 * `fetchAndBlame` unlocks the path (card `bl-10`); a saved file that differs from `head`
 * gets a working tree blame that is never stored (card `bl-11`); otherwise the key finds
 * a shared entry or a new blame is stored. Masked results (card `km-4`), the ignore file
 * hashes git refused (card `bl-9`) and the unlocked paths live in this engine's memory.
 * @param options - The runner that starts every git call, the key memory that gives
 *   keys and masks, the shared cache store, and the blame settings.
 * @returns The engine; it holds no process until a request is made.
 */
export function createBlameEngine({
  runner,
  keys,
  store,
  settings,
  defersPartialClones,
}: BlameEngineOptions): BlameEngine {
  const context: EngineContext = {
    runner,
    keys,
    store,
    ignoreFiles: createIgnoreFileMemory(settings),
    unlocked: createUnlockedPaths(defersPartialClones),
    masks: createMaskedBlames(keys),
    isSavedAsHead,
  };
  return {
    ...requestsOf(context),
    // Nothing is on the disk that could differ, and the memory of the keys is that of `HEAD`.
    ofCommit: requestsOf({
      ...context,
      isSavedAsHead: async () => ({ ok: true, value: true }),
      keys: { ...keys, keyFor: keys.keyAt },
    }),
    blameContents: async (wt, path, contents, signal) =>
      endDeferral(
        context,
        wt,
        path,
        'HEAD',
        await blameContents(context, wt, path, contents, signal),
        signal,
      ),
    recheck: (wt, path, head, signal) =>
      recheck(context, wt, path, head, signal),
  };
}
