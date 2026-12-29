import type { CacheStore } from '#core/tools/cache-store';
import type { Result, Sha } from '#core/tools/git';
import type { BlameKey, KeyError, KeyMemory } from '#core/tools/key-memory';
import type { RepoWorktree } from '#core/tools/repo';
import { BLAME_NAMESPACE } from '#core/tools/blame-engine/constants/blameFormat';
import { BLAME_SOURCE } from '#core/tools/blame-engine/constants/sources';
import type { BlameOptions } from '#core/tools/blame-engine/types/blameSettings';
import type {
  BlameAnswer,
  BlameError,
  FileBlame,
} from '#core/tools/blame-engine/types/fileBlame';
import { encodeEntry } from '../../entry/encodeEntry';
import { serializeKey } from '../../entry/serializeKey';
import type { IgnoreFileMemory } from '../memory/createIgnoreFileMemory';
import { ignoreFileUseOf } from './ignoreFileUseOf';

/**
 * Answers with a blame just run: a working tree blame as it is, a blame at `head`
 * stored under the key of the options it used, when that key is unchanged after the
 * run; a key that cannot be found leaves the answer without one.
 * @param context - The key memory, the shared store and the refused ignore files.
 * @param wt - The worktree the blame ran in.
 * @param path - The blamed path's bytes.
 * @param head - The commit blamed, or `undefined` for a working tree blame.
 * @param options - The options the request chose.
 * @param key - The key looked up under `options`, when one was.
 * @param run - The table and the options it was made with.
 * @returns The answer; storing the table is an effect beyond it.
 */
export async function answerRun(
  context: {
    readonly keys: KeyMemory;
    readonly store: CacheStore;
    readonly ignoreFiles: IgnoreFileMemory;
    /** Ends the reads of the key. */
    readonly signal?: AbortSignal;
  },
  wt: RepoWorktree,
  path: Uint8Array,
  head: Sha | undefined,
  options: BlameOptions,
  key: Result<BlameKey, KeyError> | undefined,
  run: { blame: FileBlame; options: BlameOptions },
): Promise<Result<BlameAnswer, BlameError>> {
  const { keys, store, ignoreFiles, signal } = context;
  const used = run.options;
  const storable = ignoreFiles.settle(wt, used);
  if (head === undefined) {
    return {
      ok: true,
      value: {
        blame: run.blame,
        source: BLAME_SOURCE.workingTree,
        ...ignoreFileUseOf(used),
      },
    };
  }
  const usedKey =
    used === options && key?.ok
      ? key
      : await keys.keyFor(wt, path, head, used.keyText, signal);
  const entry = usedKey.ok
    ? encodeEntry(run.blame, usedKey.value.commit.length / 2)
    : undefined;
  const stored = usedKey.ok ? serializeKey(usedKey.value) : undefined;
  if (stored !== undefined && storable && entry !== undefined) {
    const now = await keys.keyFor(wt, path, head, used.keyText, signal);
    if (now.ok && Buffer.from(serializeKey(now.value)).equals(stored)) {
      await store.put(BLAME_NAMESPACE, stored, entry);
    }
  }
  const value = {
    blame: run.blame,
    source: BLAME_SOURCE.git,
    ...ignoreFileUseOf(used),
  };
  return {
    ok: true,
    value: usedKey.ok ? { ...value, key: usedKey.value } : value,
  };
}
