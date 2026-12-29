import type { Sha } from '#core/tools/git';

/** A pull request as a list shows it. */
export interface PullSummary {
  readonly number: number;
  readonly title: string;
  /** In Unix seconds. */
  readonly updatedAt: number;
  /** The login; missing when the account is gone. */
  readonly author?: string;
}

/** One page of a list. */
export interface PullPage {
  readonly pulls: readonly PullSummary[];
  /** Asks for the next page; missing on the last one. */
  readonly next?: string;
}

/** What a diff of a pull request needs, by GitHub's word. */
export interface PullFacts {
  readonly number: number;
  readonly title: string;
  readonly state: 'open' | 'closed' | 'merged';
  /** The base branch; its name is text to show, never an argument of git. */
  readonly base: { readonly name: string; readonly commit: Sha };
  readonly head: Sha;
  /** The commit that merged it, when it is merged and GitHub names one. */
  readonly merge?: Sha;
  readonly files: number;
  readonly additions: number;
  readonly deletions: number;
}

/**
 * What reviewers and checks say; each part is missing when GitHub has none, and the checks are
 * `unknown` when the token may not see them.
 */
export interface PullReview {
  readonly decision?: 'approved' | 'changes-requested' | 'review-required';
  readonly checks?: 'passed' | 'failed' | 'pending' | 'unknown';
}
