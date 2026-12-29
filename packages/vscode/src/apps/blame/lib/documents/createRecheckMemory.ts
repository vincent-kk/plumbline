import type { Sha } from '@plumbline/core/tools/git';

/** What a recheck is of; other options of the blame have an entry of their own in the cache. */
export type RecheckSlot = readonly [
  gitDir: string,
  path: Uint8Array,
  head: Sha,
  options: string,
];

/** Which rechecks ran or run, per worktree, path, `HEAD` and options (cards `km-3`, `km-4`). */
export interface RecheckMemory {
  /**
   * Whether a recheck ran or runs.
   * @param era - The worktree's present mask era; a recheck of an earlier era does not
   *   count, because its mask ended.
   */
  has(slot: RecheckSlot, era: number): boolean;
  add(slot: RecheckSlot, era: number): void;
  /** Lets a recheck that failed or was cancelled run again. */
  delete(slot: RecheckSlot): void;
  /**
   * `head` was read for a document of the worktree. A `HEAD` other than the last one
   * seen in the worktree, by any document, forgets the worktree's rechecks: the move
   * ended its masks. Comparing per worktree rather than per record also covers a
   * file that was closed while `HEAD` left and came back.
   */
  headSeen(gitDir: string, head: Sha): void;
}

const keyOf = ([gitDir, path, head, options]: RecheckSlot) =>
  [gitDir, Buffer.from(path).toString('hex'), head, options].join('\0');

/**
 * Creates the recheck memory of the lenses, kept for the session.
 * @returns The memory; it remembers nothing until a recheck is added.
 */
export function createRecheckMemory(): RecheckMemory {
  /** The mask era each recheck started in. */
  const slots = new Map<string, number>();
  const heads = new Map<string, Sha>();
  return {
    has: (slot, era) => slots.get(keyOf(slot)) === era,
    add: (slot, era) => slots.set(keyOf(slot), era),
    delete: (slot) => slots.delete(keyOf(slot)),
    headSeen: (gitDir, head) => {
      const last = heads.get(gitDir);
      heads.set(gitDir, head);
      if (last === undefined || last === head) {
        return;
      }
      for (const slot of slots.keys()) {
        if (slot.startsWith(`${gitDir}\0`)) {
          slots.delete(slot);
        }
      }
    },
  };
}
