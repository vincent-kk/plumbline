import type { Sha } from '@plumbline/tools/git';

/** Commits that become one, or one that stays by itself. */
export interface CommitGroup {
  /** In the order in which they are now, the oldest first. */
  readonly commits: readonly Sha[];
  /**
   * The message of the joined commit, in UTF-8; that of the preview when missing. One commit alone
   * keeps its own.
   */
  readonly message?: string;
}

/**
 * The new order of the last commits of the present branch, the oldest first. It names every
 * commit from the oldest that changes its place up to the end of the branch, each once.
 */
export interface RewritePlan {
  readonly groups: readonly CommitGroup[];
}
