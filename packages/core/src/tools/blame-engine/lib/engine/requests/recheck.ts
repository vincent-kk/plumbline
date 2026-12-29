import type { Result, Sha } from '#core/tools/git';
import type { RepoWorktree } from '#core/tools/repo';
import type { BlameError } from '#core/tools/blame-engine/types/fileBlame';
import { serializeKey } from '../../entry/serializeKey';
import { readStored } from '../answers/readStored';
import { runBlame } from '../runBlame';
import { sameTable } from '../sameTable';
import type { EngineContext } from './engineContext';
import { keyOf } from './utils/keyOf';

/**
 * Answers `BlameEngine.recheck`: blames again and masks a path whose table differs
 * from the cached one.
 * @param context - The engine's collaborators and memory.
 * @param wt - The worktree asked about.
 * @param path - The path's bytes.
 * @param head - The commit blamed.
 * @param signal - Aborts the git call.
 * @returns Whether the path was masked for a difference, or why the recheck failed. A
 *   difference found after the masks ended masks nothing (card `km-4`).
 */
export async function recheck(
  context: EngineContext,
  wt: RepoWorktree,
  path: Uint8Array,
  head: Sha,
  signal?: AbortSignal,
): Promise<Result<boolean, BlameError>> {
  const { runner, keys, store, ignoreFiles, masks } = context;
  const options = ignoreFiles.optionsFor(wt);
  const key = await keyOf(context, wt, path, head, options, signal);
  if (!key.ok) {
    return key;
  }
  const era = keys.maskEra(wt);
  const stored = await readStored(store, serializeKey(key.value));
  if (stored === undefined) {
    return { ok: true, value: false };
  }
  const fresh = await runBlame(runner, wt, path, head, options, { signal });
  if (!fresh.ok) {
    return fresh;
  }
  ignoreFiles.settle(wt, fresh.value.options);
  if (fresh.value.options !== options || sameTable(stored, fresh.value.blame)) {
    return { ok: true, value: false };
  }
  return {
    ok: true,
    value: masks.add(wt, path, head, options.keyText, fresh.value.blame, era),
  };
}
