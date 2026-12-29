import { GIT_ERROR, type Result, type Sha } from '#core/tools/git';
import type { RepoWorktree } from '#core/tools/repo';
import { BLAME_ERROR } from '#core/tools/blame-engine/constants/errorKinds';
import { BLAME_SOURCE } from '#core/tools/blame-engine/constants/sources';
import type {
  BlameAnswer,
  BlameError,
} from '#core/tools/blame-engine/types/fileBlame';
import { serializeKey } from '../../entry/serializeKey';
import { prefetchBlameObjects } from '../../fetch/prefetchBlameObjects';
import { answerRun } from '../answers/answerRun';
import { knownAnswer } from '../answers/knownAnswer';
import { readStored } from '../answers/readStored';
import { blameFile } from './blameFile';
import type { EngineContext } from './engineContext';
import { blameFetchingMissing } from './utils/blameFetchingMissing';
import { isAbsentAt } from '../utils/isAbsentAt';

/**
 * Answers `BlameEngine.fetchAndBlame`: fetches what a partial clone lacks, blames,
 * and unlocks the path, also when `head` does not have it and there is nothing to fetch.
 * @param context - The engine's collaborators and memory.
 * @param wt - The worktree asked about.
 * @param path - The path's bytes.
 * @param head - The commit the saved file is compared with and blamed at.
 * @param signal - Aborts the git calls.
 * @returns The answer, or why the file has none.
 */
export async function fetchAndBlame(
  context: EngineContext,
  wt: RepoWorktree,
  path: Uint8Array,
  head: Sha,
  signal?: AbortSignal,
): Promise<Result<BlameAnswer, BlameError>> {
  const { runner, keys, store, ignoreFiles, unlocked } = context;
  const { isSavedAsHead } = context;
  if (!wt.partialClone) {
    return blameFile(context, wt, path, head, signal);
  }
  const promisor = await prefetchBlameObjects(runner, wt, head, path, signal);
  if (!promisor.ok) {
    return promisor;
  }
  const saved = await isSavedAsHead(runner, wt, path, head, signal);
  if (!saved.ok) {
    return saved;
  }
  const options = ignoreFiles.optionsFor(wt);
  const at = saved.value ? head : undefined;
  const key =
    at === undefined
      ? undefined
      : await keys.keyFor(wt, path, at, options.keyText, signal);
  const stored = key?.ok
    ? await readStored(store, serializeKey(key.value))
    : undefined;
  if (key?.ok && stored !== undefined) {
    unlocked.unlock(wt, path);
    const source = BLAME_SOURCE.cache;
    return knownAnswer({ blame: stored, key: key.value, source }, options);
  }
  const run = await blameFetchingMissing(runner, wt, path, at, options, {
    head,
    ...promisor.value,
    signal,
  });
  if (!run.ok) {
    const { error } = run;
    const isUnfound = error.kind === BLAME_ERROR.deferredPartialClone;
    if (
      error.kind === BLAME_ERROR.notBlameable ||
      (isUnfound && (await isAbsentAt(runner, wt, path, head, signal)))
    ) {
      // Nothing is left to fetch, so the path must not ask the user again.
      unlocked.unlock(wt, path);
      return { ok: false, error: { kind: BLAME_ERROR.notBlameable } };
    }
    const reason = GIT_ERROR.dataNotFetched;
    return isUnfound
      ? { ok: false, error: { kind: BLAME_ERROR.fetchFailed, reason } }
      : run;
  }
  unlocked.unlock(wt, path);
  return answerRun(
    { ...context, signal },
    wt,
    path,
    at,
    options,
    key,
    run.value,
  );
}
