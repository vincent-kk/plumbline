import type { CacheStore } from '#core/tools/cache-store';
import type { GitRunner } from '#core/tools/git';
import type { KeyMemory } from '#core/tools/key-memory';
import type { IgnoreFileMemory } from '../memory/createIgnoreFileMemory';
import type { MaskedBlames } from '../memory/createMaskedBlames';
import type { UnlockedPaths } from '../memory/createUnlockedPaths';
import type { isSavedAsHead } from '../isSavedAsHead';

/** What one engine's requests read: its collaborators and its memory. */
export interface EngineContext {
  /** Starts every git call. */
  readonly runner: GitRunner;
  /** Gives keys and masks. */
  readonly keys: KeyMemory;
  /** The shared cache store. */
  readonly store: CacheStore;
  /** The refused ignore files, and the options of a request. */
  readonly ignoreFiles: IgnoreFileMemory;
  /** The paths of partial clones the user unlocked. */
  readonly unlocked: UnlockedPaths;
  /** Tells whether what is blamed is as the commit has it; for the file on the disk git compares the two. */
  readonly isSavedAsHead: typeof isSavedAsHead;
  /** The masked results. */
  readonly masks: MaskedBlames;
}
