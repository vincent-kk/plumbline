import type { RepoWorktree } from '#core/tools/repo';
import { slotOf } from './slotOf';

/** The paths of partial clones the user has unlocked (card `bl-10`). */
export interface UnlockedPaths {
  /**
   * Tells whether a blame of `path` waits for the user's `fetchAndBlame`.
   * @param wt - The worktree asked about.
   * @param path - The path's bytes.
   * @returns Whether the clone is partial and the path is not unlocked.
   */
  defers(wt: RepoWorktree, path: Uint8Array): boolean;
  /**
   * Unlocks `path` in this worktree for later requests.
   * @param wt - The worktree.
   * @param path - The path's bytes.
   */
  unlock(wt: RepoWorktree, path: Uint8Array): void;
}

/**
 * Creates one engine's memory of unlocked paths.
 * @param isLocking - Whether the paths of a partial clone are locked in the beginning.
 */
export function createUnlockedPaths(isLocking = true): UnlockedPaths {
  const unlocked = new Set<string>();
  return {
    defers: (wt, path) =>
      isLocking && wt.partialClone && !unlocked.has(slotOf(wt, path)),
    unlock: (wt, path) => {
      unlocked.add(slotOf(wt, path));
    },
  };
}
