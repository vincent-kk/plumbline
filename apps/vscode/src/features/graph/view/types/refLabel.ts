import type { IconName } from '#vscode/tools/page-kit';

/** A reference as a row names it. */
export interface RefLabel {
  readonly kind:
    | 'current'
    /** `HEAD` on no branch. */
    | 'detached'
    | 'local'
    /** A local branch that another worktree has checked out. */
    | 'elsewhere'
    | 'remote'
    | 'tag'
    | 'stash';
  readonly icon: IconName;
  readonly name: string;
  /** Its whole name; for a stash its commit, as its place in the list changes. */
  readonly ref: string;
  /** The remotes that have the branch at the same commit. */
  readonly remotes: readonly string[];
  /** The remote of a branch that is only there. */
  readonly remote?: string;
  /** What it is, for the pointer and for a screen reader. */
  readonly told: string;
}
