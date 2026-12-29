import { countingRunner } from '#core/__tests__/helpers/countingRunner';
import type { CacheStore } from '#core/tools/cache-store';
import { createMemoryCacheStore } from '#core/tools/cache-store/lib/memory/createMemoryCacheStore';
import type { GitRunner } from '#core/tools/git';
import { createKeyMemory } from '#core/tools/key-memory';
import type { RepoWorktree } from '#core/tools/repo';
import { createBlameEngine } from '../../lib/engine/createBlameEngine';
import type { BlameSettings } from '../../types/blameSettings';

/** The worktree record of a test repository's main or linked worktree. */
export function worktreeOf(
  root: string,
  gitDir: string,
  commonDir = gitDir,
): RepoWorktree {
  return { root, gitDir, commonDir, partialClone: false };
}

/** The product defaults of the blame settings. */
export const DEFAULT_SETTINGS: BlameSettings = {
  detectMovedLines: true,
  useIgnoreRevsFile: true,
};

/**
 * An engine over a counting runner, a fresh key memory and `store`, so a test can
 * count the git calls of each answer.
 * @param settings - Read at every request, as the extension's settings are.
 * @param inner - The runner the counting runner wraps.
 */
export function countedEngine(
  store: CacheStore = createMemoryCacheStore(),
  settings: () => BlameSettings = () => DEFAULT_SETTINGS,
  inner?: GitRunner,
) {
  const { runner, calls } = countingRunner(inner);
  const keys = createKeyMemory(runner);
  return {
    engine: createBlameEngine({ runner, keys, store, settings }),
    keys,
    store,
    calls,
  };
}

/** The path bytes of a name. */
export const bytes = (text: string) => Uint8Array.from(Buffer.from(text));
