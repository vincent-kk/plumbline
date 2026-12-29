import type { Result, Sha } from '#core/tools/git';
import type { RepoWorktree } from '#core/tools/repo';
import { BLAME_ERROR } from '#core/tools/blame-engine/constants/errorKinds';
import type {
  BlameAnswer,
  BlameError,
} from '#core/tools/blame-engine/types/fileBlame';
import { answerRun } from '../answers/answerRun';
import { runBlame } from '../runBlame';
import type { EngineContext } from './engineContext';
import { keyOf } from './utils/keyOf';

/**
 * Answers `BlameEngine.blameWithMarks` with a porcelain blame at `head`.
 * @param context - The engine's collaborators and memory.
 * @param wt - The worktree asked about.
 * @param path - The path's bytes.
 * @param head - The commit blamed.
 * @param signal - Aborts the git calls.
 * @returns The answer, or why the file has none.
 */
export async function blameWithMarks(
  context: EngineContext,
  wt: RepoWorktree,
  path: Uint8Array,
  head: Sha,
  signal?: AbortSignal,
): Promise<Result<BlameAnswer, BlameError>> {
  const { runner, ignoreFiles, unlocked } = context;
  if (unlocked.defers(wt, path)) {
    return { ok: false, error: { kind: BLAME_ERROR.deferredPartialClone } };
  }
  const options = ignoreFiles.optionsFor(wt);
  const key = await keyOf(context, wt, path, head, options, signal);
  if (!key.ok) {
    return key;
  }
  const run = await runBlame(runner, wt, path, head, options, { signal });
  return run.ok
    ? answerRun({ ...context, signal }, wt, path, head, options, key, run.value)
    : run;
}
