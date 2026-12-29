import type { GitRunner, Result, Sha, Worktree } from '#core/tools/git';
import type { KeyError } from '../../types/blameKey';
import type { WorktreeMemory } from '../../types/worktreeMemory';
import { readLastChange } from '../key/readLastChange';
import { pathKey } from './pathKey';

/**
 * Gives the last commit that changed `path` at `head`, from memory when it holds the
 * answer for that `HEAD`, and remembers what git answers. An answer of an earlier era or
 * of another `HEAD` than the present one is given and not kept.
 */
export async function commitOf(
  runner: GitRunner,
  wt: Worktree,
  memory: WorktreeMemory,
  head: Sha,
  path: Uint8Array,
  signal?: AbortSignal,
): Promise<Result<Sha, KeyError>> {
  const key = pathKey(path);
  const { era } = memory;
  const known = memory.head === head ? memory.commits.get(key) : undefined;
  if (known !== undefined) {
    return { ok: true, value: known };
  }
  const found = await readLastChange(runner, wt, head, path, signal);
  if (found.ok && memory.head === head && memory.era === era) {
    memory.commits.set(key, found.value);
  }
  return found;
}
