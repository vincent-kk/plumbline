import type { Sha } from '@plumbline/core/tools/git';
import type { Verdict } from './toPage';

/** The pull request that unsent work belongs to, and the user who did it. */
export interface UnsentOwner {
  readonly host: string;
  readonly owner: string;
  readonly repo: string;
  readonly number: number;
  /** Another account of the user has other work. */
  readonly login: string;
}

/**
 * Keeps the operations of each owner on this machine. Other windows use the same ones at the same time, so that an
 * operation is only ever added.
 */
export interface UnsentFiles {
  /**
   * Reads all operations in their order, of which nothing is trusted. One that was cut, as when the machine stopped while
   * it was written, is left out.
   */
  read(owner: UnsentOwner): Promise<readonly unknown[]>;
  append(
    owner: UnsentOwner,
    operations: readonly UnsentOperation[],
  ): Promise<void>;
  /**
   * Removes them all, unless a line of them was cut or something was written in the last day: another window can be about
   * to add to them. It is called when nothing waits.
   */
  removeOld(owner: UnsentOwner): Promise<void>;
  /**
   * Looks through the operations of every owner and removes those that are done, by the rule of `removeOld`. What cannot be
   * read or removed stays, and is not told.
   * @param isDone - Tells by all operations of one owner, of which nothing is trusted, that nothing waits any more.
   */
  removeAllOld(
    isDone: (operations: readonly unknown[]) => boolean,
  ): Promise<void>;
}

/** What the user says of the whole, in the form of a review. */
export interface UnsentDraft {
  readonly verdict: Verdict;
  /** As it was written. */
  readonly body: string;
}

/** What the user says of a file, while GitHub says something else. */
export interface UnsentTick {
  readonly isViewed: boolean;
  /** The id of the content that the user has read. */
  readonly blob: Sha;
}

/** A comment on lines of the head of a pull request. */
export interface UnsentComment {
  readonly id: string;
  /** The head that the user has read; the lines are counted in it. */
  readonly commit: Sha;
  readonly path: string;
  /** From 1; the last one of several. */
  readonly line: number;
  /** The first one of several. */
  readonly startLine?: number;
  readonly body: string;
}

/** A review that was about to leave. It is open until it is known what became of it. */
export interface ReviewAttempt extends UnsentDraft {
  readonly id: string;
  /** Right before it left, in Unix seconds by the clock of this machine, which all windows have. */
  readonly at: number;
  /** The same by the clock of GitHub, which its reviews are dated by; missing when it did not say. */
  readonly githubAt?: number;
  readonly commit: Sha;
  /** As they were sent, for the user can delete one that waits. */
  readonly comments: readonly UnsentComment[];
  /** When it was known that no answer comes; missing while it can still be sent. */
  readonly lostAt?: number;
}

/** One thing that the user did, or that became of a review. */
export type UnsentOperation =
  | ({ readonly op: 'attempt' } & Omit<ReviewAttempt, 'lostAt'>)
  /** No answer came. */
  | { readonly op: 'lost'; readonly id: string; readonly at: number }
  /** GitHub has the review, so its comments wait no more, nor does the form while it says the same. */
  | { readonly op: 'arrived'; readonly id: string }
  /** GitHub does not have it. */
  | { readonly op: 'closed'; readonly id: string }
  /**
   * The id that GitHub gave to a review that arrived, so that it is never taken for another one with the same words. It is
   * no field of `arrived`, which a window of the version before must go on to understand, while it skips this one.
   */
  | { readonly op: 'review'; readonly id: string }
  /** The whole form as it is now; one that says nothing ends what waited of it. */
  | ({ readonly op: 'draft' } & UnsentDraft)
  | ({ readonly op: 'tick'; readonly path: string } & UnsentTick)
  /** With `was` it lets go of that very tick, and leaves one that was made since. */
  | {
      readonly op: 'untick';
      readonly path: string;
      readonly was?: UnsentTick;
    }
  /** A mark is about to leave for GitHub. */
  | ({ readonly op: 'mark'; readonly path: string } & UnsentTick)
  | ({ readonly op: 'comment' } & UnsentComment)
  | { readonly op: 'drop'; readonly id: string };

/** What waits to be sent. */
export interface Unsent {
  /** By path. */
  readonly ticks: ReadonlyMap<string, UnsentTick>;
  /** The last mark that left for each path, which GitHub can have. */
  readonly marks: ReadonlyMap<string, UnsentTick>;
  /** In the order in which they were written. */
  readonly comments: readonly UnsentComment[];
  /** What the form holds; missing when it says nothing. */
  readonly draft?: UnsentDraft;
  /** What the form said that arrived last, by which it is known why a form is empty. */
  readonly taken?: UnsentDraft & {
    /** That of its attempt. */
    readonly id: string;
  };
  /** The ids of the reviews that are known to have arrived. */
  readonly reviews: ReadonlySet<string>;
  /** The reviews of which nobody knows whether GitHub has them, the first one first. */
  readonly attempts: readonly ReviewAttempt[];
}
