import type { Sha, SharedRead } from '#core/tools/git';
import type { GitFileHashes } from '../lib/key/hashGitFiles';
import type { GitFilePaths } from '../lib/key/readGitFilePaths';

/** What one worktree remembers. */
export interface WorktreeMemory {
  /** The `HEAD` the remembered commits belong to. */
  head: Sha | undefined;
  /** Last changing commits by hexadecimal path key. */
  readonly commits: Map<string, Sha>;
  /** Masked paths by hexadecimal path key, with the `HEAD` of the mask. */
  readonly masks: Map<string, Sha>;
  /** The read of the boundary file paths, shared by all who need them. */
  paths: SharedRead<GitFilePaths> | undefined;
  /** The hashes the remembered commits were found under. */
  hashes: GitFileHashes | undefined;
  /** The git version the memory was built under. */
  version: string | undefined;
  /**
   * Bumped whenever the masks end; a lookup or a recheck that started in an earlier era
   * does not record its answer.
   */
  era: number;
  /** The chain of `HEAD` transitions; each request waits for it. */
  moving: Promise<void>;
}
