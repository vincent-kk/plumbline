import type { Result, Sha } from '#core/tools/git';
import type { BlameKey } from '#core/tools/key-memory';
import type { RepoWorktree } from '#core/tools/repo';
import { BLAME_SOURCE } from '#core/tools/blame-engine/constants/sources';
import type { BlameOptions } from '#core/tools/blame-engine/types/blameSettings';
import type {
  BlameAnswer,
  BlameError,
} from '#core/tools/blame-engine/types/fileBlame';
import { knownAnswer } from '../answers/knownAnswer';
import { runBlame } from '../runBlame';
import type { EngineContext } from './engineContext';

/**
 * Blames a masked path again whose table was let go, and remembers the table as the recheck did. The shared entry is neither
 * read nor written: it is right for other worktrees.
 * @param key - Names the shared entry of the path.
 */
export async function blameMasked(
  { ignoreFiles, keys, masks, runner }: EngineContext,
  wt: RepoWorktree,
  path: Uint8Array,
  head: Sha,
  options: BlameOptions,
  key: BlameKey,
  signal?: AbortSignal,
): Promise<Result<BlameAnswer, BlameError>> {
  const era = keys.maskEra(wt);
  const run = await runBlame(runner, wt, path, head, options, { signal });
  if (!run.ok) {
    return run;
  }
  const { blame, options: used } = run.value;
  ignoreFiles.settle(wt, used);
  masks.add(wt, path, head, used.keyText, blame, era);
  const source = BLAME_SOURCE.mask;
  return knownAnswer({ blame, source, ...(used === options && { key }) }, used);
}
