import type { Result } from '#core/tools/git';
import type { RepoWorktree } from '#core/tools/repo';
import { BLAME_ERROR } from '#core/tools/blame-engine/constants/errorKinds';
import type { BlameError } from '#core/tools/blame-engine/types/fileBlame';
import { isAbsentAt } from '../../utils/isAbsentAt';
import type { EngineContext } from '../engineContext';

/**
 * Keeps an unlocked path from being deferred for ever: a file its revision does not have,
 * such as an untracked one, has nothing to fetch, so it is `not-blameable`, also when git
 * named an object of older history that it missed on the way. A locked path
 * stays deferred without a git call.
 * @param revision - The commit blamed, or `HEAD`.
 * @param answer - The answer of an automatic request.
 */
export async function endDeferral<T>(
  { runner, unlocked }: EngineContext,
  wt: RepoWorktree,
  path: Uint8Array,
  revision: string,
  answer: Result<T, BlameError>,
  signal?: AbortSignal,
): Promise<Result<T, BlameError>> {
  const isOpen =
    !answer.ok &&
    answer.error.kind === BLAME_ERROR.deferredPartialClone &&
    !unlocked.defers(wt, path);
  return isOpen && (await isAbsentAt(runner, wt, path, revision, signal))
    ? { ok: false, error: { kind: BLAME_ERROR.notBlameable } }
    : answer;
}
