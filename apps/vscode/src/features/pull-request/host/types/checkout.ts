import type { GitError, Result, Sha } from '@plumbline/tools/git';
import type { PullFacts } from '@plumbline/tools/github';
import type { CheckedOut, RepoWorktree } from '@plumbline/tools/repo';
import type {
  AskedPull,
  PullDiffFailure,
} from '@plumbline/features/pull-request/diff';
import type { REVIEW_TEXT } from '../constants/presentation';

/** Where a press on the button goes. */
export type CheckoutTarget =
  | {
      /** `branch` for one with a branch in its own repository; `pull` when that is in a fork or gone. */
      readonly kind: 'branch' | 'pull';
      /** The short name of the branch here: for `branch` that of the remote one. */
      readonly name: string;
      readonly pull: AskedPull;
      readonly facts: PullFacts;
    }
  | { readonly kind: 'back'; readonly to: CheckedOut };

/** Why nothing was tried, by the words that there are for it. */
export type RefusalReason = keyof typeof REVIEW_TEXT.branch.reasons;

/** What became of a press. */
export type CheckoutEnd =
  | {
      readonly kind: 'done';
      /** Why git did not bring the branch to the newest commit, in its words, as when it has others of its own. */
      readonly notUpdated?: string;
      /** What git or a hook said when it ended with an error although the switch was made. */
      readonly said?: string;
    }
  /** Nothing was tried; the reason is missing when there are no words for it. */
  | { readonly kind: 'refused'; readonly reason?: RefusalReason }
  | { readonly kind: 'not-fetched'; readonly failure: PullDiffFailure }
  /** The words of git, which can be none. */
  | { readonly kind: 'failed'; readonly text: string };

/** What a worktree had checked out before the button switched it. */
export interface PlaceBefore {
  /** The short name of the branch that it switched to; the way back is known only while that is checked out. */
  readonly on: string;
  readonly from: CheckedOut;
}

/** What the button for the branch of a pull request needs of git and of the window. */
export interface Checkout {
  /** Reads what is checked out; nothing on a branch without a commit. */
  read(
    wt: RepoWorktree,
    signal: AbortSignal,
  ): Promise<Result<CheckedOut | undefined, GitError>>;
  /**
   * Tells whether what is checked out has a commit in its history; not when git fails, and nothing when the end of a shallow clone can hide
   * it.
   */
  has(wt: RepoWorktree, commit: Sha): Promise<boolean | undefined>;
  /** Hears whenever `read` may have another answer, whoever changed it. */
  watch(wt: RepoWorktree, changed: () => void): { dispose(): void };
  /**
   * Checks something out. It asks nothing, and rejects only for a defect.
   * @param signal - Ends a wait for a remote, which comes to `not-fetched` by `cancelled`. What git changes here is never
   *   stopped halfway.
   */
  go(
    wt: RepoWorktree,
    target: CheckoutTarget,
    signal: AbortSignal,
  ): Promise<CheckoutEnd>;
  /** Gives the way back of a worktree, which outlives the window. */
  before(wt: RepoWorktree): PlaceBefore | undefined;
  /** Keeps it, or forgets it when it is missing. */
  keepBefore(wt: RepoWorktree, place?: PlaceBefore): void;
}
