import type { PullListKind } from '@plumbline/core/tools/github';

/** What was done with the reviewer before anybody looks at it, and how git and GitHub answer it. */
export interface ReviewCase {
  /** The list that was asked for; that of the open ones to review when omitted. */
  readonly list?: PullListKind;
  /** The pull request of that list that is shown beside it. */
  readonly previewed?: number;
  /** The pull request of that list that is read. */
  readonly pull?: number;
  /** What was opened then: a file by its path, or every file at once. */
  readonly opened?: { readonly path: string } | 'all';
  /** The file whose comments were left out before that, by which they are left out of the next one too. */
  readonly codeOnlyFrom?: string;
  /** A comment that was written in it before, and not sent. */
  readonly commented?: {
    readonly path: string;
    /** From 1, on the right side. */
    readonly line: number;
    readonly body: string;
  };
  /** What the check presses after that and before it reads, as in a scene of the graph. */
  readonly presses?: readonly string[];
  /** The folder has a second remote with another repository. */
  readonly hasFork?: true;
  /** The list has one with as many files as GitHub tells of at most. */
  readonly hasLargest?: true;
  /** The usual pull request has the longer comparison of the picture for the marketplace. */
  readonly isPictured?: true;
  /** Only the first files and conversations could be asked for. */
  readonly isCutShort?: true;
  /** What reviewers and checks say of the rows of a list could not be asked for. */
  readonly hasNoMarks?: true;
  /** What a refresh finds, after which the check begins to press. */
  readonly refreshed?: 'new-commits' | 'no-answer';
  /**
   * What becomes of a review that is sent; all of it arrives when omitted, and with `when-told` once the command of the
   * preview says so. With `waits` another window has just sent one, of which nobody knows yet whether it arrived.
   */
  readonly sending?:
    | 'never-ends'
    | 'when-told'
    | 'needs-sign-in'
    | 'new-commits'
    | 'refused'
    | 'marks-refused'
    | 'no-answer'
    | 'waits';
  /** The server knows nothing of the files that the user has viewed. */
  readonly isOlderServer?: true;
  /** The branch that is checked out at the beginning, `main` when omitted. */
  readonly checkedOut?: string;
  /** The commit that is checked out at the beginning, in place of a branch. */
  readonly detachedAt?: string;
  /** What becomes of a press that checks something out, when not all is well. */
  readonly switching?: 'never-ends' | 'refused' | 'way-back-gone';
  /** How GitHub answers for a list, when not well. */
  readonly listing?: 'never-ends' | 'needs-sign-in';
  /** Its commits are listed only after its files are known. */
  readonly commitsLast?: true;
  /** What becomes of the commits of a pull request, when not all is well. */
  readonly fetching?: 'never-ends' | 'fails';
}
