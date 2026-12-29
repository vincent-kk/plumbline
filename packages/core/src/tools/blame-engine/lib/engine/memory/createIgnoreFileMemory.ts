import type { RepoWorktree } from '#core/tools/repo';
import { IGNORE_FILE_USE } from '#core/tools/blame-engine/constants/ignoreFileUses';
import type {
  BlameOptions,
  BlameSettings,
} from '#core/tools/blame-engine/types/blameSettings';
import { blameOptionsFor } from '../../options/blameOptionsFor';
import { hashIgnoreRevsFile } from '../../options/hashIgnoreRevsFile';

/** The ignore file hashes git refused (card `bl-9`), and what depends on them. */
export interface IgnoreFileMemory {
  /**
   * Chooses the blame options of a request.
   * @param wt - The worktree whose ignore file is hashed.
   * @returns The options under the current settings and the refused hashes.
   */
  optionsFor(wt: RepoWorktree): BlameOptions;
  /**
   * Remembers a refused ignore file when the file git read is still the one hashed
   * before the run, and tells whether the table may be stored.
   * @param wt - The worktree the blame ran in.
   * @param used - The options the blame was made with.
   * @returns Whether the table may be stored.
   */
  settle(wt: RepoWorktree, used: BlameOptions): boolean;
}

/**
 * Creates one engine's memory of refused ignore files.
 * @param settings - Read at every `optionsFor`, so a changed setting applies to the
 *   next answer.
 * @returns The memory, with no refused hash yet.
 */
export function createIgnoreFileMemory(
  settings: () => BlameSettings,
): IgnoreFileMemory {
  const refused = new Set<string>();
  return {
    optionsFor: (wt) =>
      blameOptionsFor(settings(), hashIgnoreRevsFile(wt.root), refused),
    settle: (wt, used) => {
      const unchanged = hashIgnoreRevsFile(wt.root) === used.ignoreHash;
      if (
        used.ignoreFile === IGNORE_FILE_USE.invalid &&
        used.ignoreHash !== undefined &&
        unchanged
      ) {
        refused.add(used.ignoreHash);
      }
      return used.ignoreFile !== IGNORE_FILE_USE.applied || unchanged;
    },
  };
}
