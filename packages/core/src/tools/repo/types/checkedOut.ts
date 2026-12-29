import type { Sha } from '#core/tools/git';

/** What a worktree has checked out. */
export type CheckedOut =
  | {
      readonly kind: 'branch';
      /** Its short name. */
      readonly name: string;
      /** The whole name of the branch that it follows; missing when it follows none. */
      readonly follows?: string;
    }
  /** No branch, as after a checkout of a commit or in the middle of a rebase. */
  | { readonly kind: 'commit'; readonly id: Sha };
