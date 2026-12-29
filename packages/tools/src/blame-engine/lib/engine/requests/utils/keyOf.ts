import type { Result, Sha } from '#tools/git';
import type { BlameKey } from '#tools/key-memory';
import type { RepoWorktree } from '#tools/repo';
import type { BlameOptions } from '#tools/blame-engine/types/blameSettings';
import type { BlameError } from '#tools/blame-engine/types/fileBlame';
import { asBlameError } from '#tools/blame-engine/lib/errors/asBlameError';
import type { EngineContext } from '../engineContext';

/**
 * Finds the key of a path at `head` for these options.
 * @returns The key, or why the file has no blame when there is none.
 */
export async function keyOf(
  { keys }: Pick<EngineContext, 'keys'>,
  wt: RepoWorktree,
  path: Uint8Array,
  head: Sha,
  { keyText }: Pick<BlameOptions, 'keyText'>,
  signal?: AbortSignal,
): Promise<Result<BlameKey, BlameError>> {
  const key = await keys.keyFor(wt, path, head, keyText, signal);
  return key.ok
    ? key
    : { ok: false, error: asBlameError(key.error, wt.partialClone) };
}
