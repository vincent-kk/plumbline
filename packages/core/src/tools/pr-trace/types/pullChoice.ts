import type { PullRequestRef } from '#core/tools/github';

/** What an answer of GitHub says about one commit. */
export type PullChoice =
  | {
      readonly kind: 'merged';
      readonly number: number;
      readonly mergedAt: number;
      readonly repository: PullRequestRef['repository'];
      /** Whether no unread pull request can have been merged earlier. */
      readonly certain: boolean;
      /**
       * Set when GitHub named none and the title of the commit does: whether that one was merged
       * when the commit was written, as with a commit that was rewritten after its merge.
       */
      readonly fromTitle?: 'same-time' | 'other-time';
    }
  | {
      readonly kind: 'open';
      readonly number: number;
      readonly repository: PullRequestRef['repository'];
    }
  /**
   * Certain only without any pull request, as a closed one can be opened again, and from a
   * remote that contains the commit.
   */
  | {
      readonly kind: 'none';
      readonly certain: boolean;
      /** The number in the title of the commit, when GitHub says it is no pull request. */
      readonly refuted?: number;
    }
  /** The asked repository does not have the commit. */
  | { readonly kind: 'unknown-commit' }
  /** Pull requests are left unread and none that was read is merged. */
  | { readonly kind: 'incomplete' };
