import type { Result } from '#core/tools/git';
import type { RepoWorktree } from '#core/tools/repo';
import { BLAME_ERROR } from '#core/tools/blame-engine/constants/errorKinds';
import { BLAME_SOURCE } from '#core/tools/blame-engine/constants/sources';
import type {
  BlameAnswer,
  BlameError,
} from '#core/tools/blame-engine/types/fileBlame';
import { ignoreFileUseOf } from '../answers/ignoreFileUseOf';
import { runBlame } from '../runBlame';
import type { EngineContext } from './engineContext';

/**
 * Answers `BlameEngine.blameContents` for unsaved text; nothing is stored.
 * @param context - The engine's collaborators and memory.
 * @param wt - The worktree asked about.
 * @param path - The path's bytes.
 * @param contents - The document's unsaved bytes.
 * @param signal - Aborts the git call.
 * @returns The `unsaved` answer, or why the text has none.
 */
export async function blameContents(
  context: EngineContext,
  wt: RepoWorktree,
  path: Uint8Array,
  contents: Uint8Array,
  signal?: AbortSignal,
): Promise<Result<BlameAnswer, BlameError>> {
  const { runner, ignoreFiles, unlocked } = context;
  if (unlocked.defers(wt, path)) {
    return { ok: false, error: { kind: BLAME_ERROR.deferredPartialClone } };
  }
  const run = await runBlame(
    runner,
    wt,
    path,
    undefined,
    ignoreFiles.optionsFor(wt),
    { signal, contents },
  );
  if (!run.ok) {
    return run;
  }
  ignoreFiles.settle(wt, run.value.options);
  return {
    ok: true,
    value: {
      blame: run.value.blame,
      source: BLAME_SOURCE.unsaved,
      ...ignoreFileUseOf(run.value.options),
    },
  };
}
