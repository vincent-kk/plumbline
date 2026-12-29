import type { Sha } from '#core/tools/git';
import type { GithubFailure } from './pulls';

/** What a review says of the whole. */
export type ReviewVerdict = 'comment' | 'approve' | 'request-changes';

/** A comment on lines of the new side of a pull request. */
export interface ReviewComment {
  readonly path: string;
  /** From 1, in the commit of the review; the last one of several. */
  readonly line: number;
  /** The first one of several. */
  readonly startLine?: number;
  readonly body: string;
}

/** A review to send. */
export interface NewReview {
  /** The commit that was read, in which the lines are counted. */
  readonly commit: Sha;
  readonly verdict: ReviewVerdict;
  readonly body: string;
  readonly comments: readonly ReviewComment[];
}

/** A review that GitHub has. */
export interface PastReview {
  readonly id: string;
  /** Missing when GitHub has it no more. */
  readonly commit?: Sha;
  /** Missing for one that was dismissed since, which tells no more what it said. */
  readonly verdict?: ReviewVerdict;
  readonly body: string;
  /** In Unix seconds, by the clock of GitHub. */
  readonly createdAt: number;
  /** The first hundred. */
  readonly comments: readonly {
    readonly path: string;
    /** Missing for a comment on a whole file. */
    readonly line?: number;
    readonly body: string;
  }[];
  /** How many there are. */
  readonly commentCount: number;
}

/** Whether a file is to count as read. */
export interface ViewedMark {
  readonly path: string;
  readonly isViewed: boolean;
}

/** What is sent at once. */
export interface Changes {
  readonly review?: NewReview;
  readonly marks: readonly ViewedMark[];
}

/** What GitHub took of one request. */
export interface Arrived {
  /** The id of the review, when it was in the request. */
  readonly review?: string;
  readonly marks: readonly ViewedMark[];
}

/** Why not all was sent. What arrived before is told apart. */
export type SendFailure =
  /** GitHub took some parts of a request or none, and says why. */
  | {
      readonly kind: 'refused';
      /** GitHub's own words, to be shown as a text and kept nowhere. */
      readonly words: readonly string[];
    }
  /** Nothing of the request was done. */
  | { readonly kind: 'not-sent'; readonly failure: GithubFailure }
  /** Nobody knows whether GitHub did what it was asked for. */
  | {
      readonly kind: 'unknown';
      /** Whether that is so for the review, and not for marks alone. */
      readonly isReview: boolean;
    };

/** The way to write to a pull request, for the account that was told. */
export interface Writing {
  /** The login of the account that will have written it. */
  readonly viewer: string;
  /** The commit whose files are marked. */
  readonly head: Sha;
  /** The last reviews of the account that was asked for, without one that it has not sent yet. */
  readonly reviews: readonly PastReview[];
  /** When GitHub answered, by the clock that `createdAt` of a review has too; missing when it did not say. */
  readonly answeredAt?: number;
  /**
   * Sends the changes, a review first. Nothing ends it but a failure or the end of the window.
   * @param onArrived - Is waited for after each request of which something arrived. What it throws ends the sending.
   * @returns Why not all was sent; nothing when all was.
   */
  send(
    changes: Changes,
    onArrived: (arrived: Arrived) => Promise<void>,
  ): Promise<SendFailure | undefined>;
}
