import type { Result, Sha } from '#core/tools/git';
import type { RepoWorktree } from '#core/tools/repo';
import { BLAME_ERROR } from '#core/tools/blame-engine/constants/errorKinds';
import { BLAME_SOURCE } from '#core/tools/blame-engine/constants/sources';
import type {
  BlameAnswer,
  BlameError,
  BlameGroup,
} from '#core/tools/blame-engine/types/fileBlame';
import { serializeKey } from '../../entry/serializeKey';
import { answerRun } from '../answers/answerRun';
import { knownAnswer } from '../answers/knownAnswer';
import { ignoreFileUseOf } from '../answers/ignoreFileUseOf';
import { readStored } from '../answers/readStored';
import { runBlame } from '../runBlame';
import { runStreamedBlame } from '../runStreamedBlame';
import { storesPorcelain } from '../storesPorcelain';
import { blameMasked } from './blameMasked';
import type { EngineContext } from './engineContext';
import { keyOf } from './utils/keyOf';

/**
 * Answers `BlameEngine.blameFile`: from the working tree, the mask, the cache or a
 * streamed blame.
 * @param context - The engine's collaborators and memory.
 * @param wt - The worktree asked about.
 * @param path - The path's bytes.
 * @param head - The commit the saved file is compared with and blamed at.
 * @param signal - Aborts the git calls.
 * @param onProgress - Gets a streamed blame's groups as they arrive.
 * @returns The answer, or why the file has none.
 */
export async function blameFile(
  context: EngineContext,
  wt: RepoWorktree,
  path: Uint8Array,
  head: Sha,
  signal?: AbortSignal,
  onProgress?: (groups: readonly BlameGroup[], lineCount: number) => void,
): Promise<Result<BlameAnswer, BlameError>> {
  const { runner, store, ignoreFiles, unlocked, masks } = context;
  const { isSavedAsHead } = context;
  if (unlocked.defers(wt, path)) {
    return { ok: false, error: { kind: BLAME_ERROR.deferredPartialClone } };
  }
  const options = ignoreFiles.optionsFor(wt);
  // Most files are saved as they are at `head`, and then the key is needed too. Neither needs the other.
  const comparing = isSavedAsHead(runner, wt, path, head, signal);
  const unneeded = new AbortController();
  const finding = keyOf(
    ...([context, wt, path, head, options] as const),
    AbortSignal.any([unneeded.signal, ...(signal ? [signal] : [])]),
  );
  // A failure of it is told only where the key is needed.
  finding.catch(() => undefined);
  let saved: Awaited<typeof comparing> | undefined;
  try {
    saved = await comparing;
  } finally {
    // A file that nobody committed has git walk the whole history for its key.
    if (!saved?.ok || !saved.value) {
      unneeded.abort();
    }
  }
  if (!saved.ok) {
    return saved;
  }
  if (!saved.value) {
    const run = await runBlame(runner, wt, path, undefined, options, {
      signal,
    });
    return run.ok
      ? answerRun(
          { ...context, signal },
          wt,
          path,
          undefined,
          options,
          undefined,
          run.value,
        )
      : run;
  }
  const key = await finding;
  if (!key.ok) {
    return key;
  }
  const mask = masks.find(wt, path, head, options.keyText);
  if (mask !== undefined) {
    const source = BLAME_SOURCE.mask;
    return knownAnswer({ blame: mask, key: key.value, source }, options);
  }
  if (masks.isLost(wt, path, head, options.keyText)) {
    return blameMasked(context, wt, path, head, options, key.value, signal);
  }
  const stored = await readStored(store, serializeKey(key.value));
  if (stored !== undefined) {
    const source = BLAME_SOURCE.cache;
    return knownAnswer({ blame: stored, key: key.value, source }, options);
  }
  const run = await runStreamedBlame(runner, wt, path, head, options, {
    signal,
    onGroups: onProgress,
  });
  if (!run.ok) {
    return run;
  }
  if (storesPorcelain(run.value.options)) {
    ignoreFiles.settle(wt, run.value.options);
    return {
      ok: true,
      value: {
        blame: run.value.blame,
        key: key.value,
        source: BLAME_SOURCE.git,
        pendingStore: true,
        ...ignoreFileUseOf(run.value.options),
      },
    };
  }
  return answerRun(
    { ...context, signal },
    wt,
    path,
    head,
    options,
    key,
    run.value,
  );
}
