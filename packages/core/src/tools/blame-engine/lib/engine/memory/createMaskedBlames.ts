import type { Sha } from '#core/tools/git';
import type { KeyMemory } from '#core/tools/key-memory';
import type { RepoWorktree } from '#core/tools/repo';
import type { FileBlame } from '#core/tools/blame-engine/types/fileBlame';
import { slotOf } from './slotOf';

/** So many tables are kept, the ones used last. Each is that of a whole file. */
const TABLES_KEPT = 16;

/** The masked results of this engine (card `km-4`). */
export interface MaskedBlames {
  /**
   * Finds the table that answers for a masked path.
   * @param wt - The worktree asked about.
   * @param path - The path's bytes.
   * @param head - The commit asked about; the mask was made at the same.
   * @param keyText - The request's options; a mask answers only under the same.
   * @returns The masked table, or `undefined` when none applies or the key memory no
   *   longer masks the path.
   */
  find(
    wt: RepoWorktree,
    path: Uint8Array,
    head: Sha,
    keyText: string,
  ): FileBlame | undefined;
  /**
   * Tells whether the path is masked at `head` but its table was let go. The shared entry is known to be wrong for it then,
   * so it has to be blamed again.
   * @param keyText - The request's options; the entry of others is another one.
   */
  isLost(
    wt: RepoWorktree,
    path: Uint8Array,
    head: Sha,
    keyText: string,
  ): boolean;
  /**
   * Remembers a table that disagrees with the shared entry and masks the path in the
   * key memory.
   * @param wt - The worktree the table was made in.
   * @param path - The path's bytes.
   * @param head - The commit blamed.
   * @param keyText - The options the table was made under.
   * @param blame - The table that answers from now on.
   * @param era - The key memory's mask era when the recheck started.
   * @returns Whether the path is masked; `false` when that era is over.
   */
  add(
    wt: RepoWorktree,
    path: Uint8Array,
    head: Sha,
    keyText: string,
    blame: FileBlame,
    era: number,
  ): boolean;
}

/**
 * Creates one engine's memory of masked results.
 * @param keys - Tells whether a path is masked, and takes new masks.
 * @returns The memory, holding no table yet.
 */
export function createMaskedBlames(keys: KeyMemory): MaskedBlames {
  const masked = new Map<
    string,
    {
      head: Sha;
      keyText: string;
      /** Missing once it was let go. */
      blame: FileBlame | undefined;
    }
  >();
  return {
    find: (wt, path, head, keyText) => {
      const slot = slotOf(wt, path);
      const mask = masked.get(slot);
      if (mask === undefined) {
        return undefined;
      }
      masked.delete(slot);
      if (!keys.isMasked(wt, path, mask.head)) {
        return undefined;
      }
      // The order of the map is that of the last use.
      masked.set(slot, mask);
      return mask.head === head && mask.keyText === keyText
        ? mask.blame
        : undefined;
    },
    isLost: (wt, path, head, keyText) => {
      const mask = masked.get(slotOf(wt, path));
      return (
        keys.isMasked(wt, path, head) &&
        (mask === undefined ||
          (mask.blame === undefined && mask.keyText === keyText))
      );
    },
    add: (wt, path, head, keyText, blame, era) => {
      const added = keys.mask(wt, path, head, era);
      if (added) {
        const slot = slotOf(wt, path);
        masked.delete(slot);
        masked.set(slot, { head, keyText, blame });
        const full = [...masked].filter(([, one]) => one.blame !== undefined);
        for (const [oldest, one] of full.slice(0, -TABLES_KEPT)) {
          masked.set(oldest, { ...one, blame: undefined });
        }
      }
      return added;
    },
  };
}
