import type { PullFacts, PullPage, PullReview } from './pullRequests';

/** What the server of a host can lack, as an older one of an enterprise. */
export type PullPart = 'viewed' | 'threads' | 'checks';

/** One comment of a conversation. */
export interface ThreadComment {
  /** The login; missing when the account is gone. */
  readonly author?: string;
  /** As its author wrote it: untrusted, and only a text. */
  readonly body: string;
  /** In Unix seconds. */
  readonly createdAt: number;
}

/** A conversation about lines of a file. */
export interface PullThread {
  readonly path: string;
  /** Counted from 1, in the file on `side`; missing for one about the whole file, or whose lines are gone. */
  readonly line?: number;
  /** The first of several lines. */
  readonly startLine?: number;
  readonly side: 'base' | 'head';
  readonly isResolved: boolean;
  /** Its lines have changed since. */
  readonly isOutdated: boolean;
  readonly comments: readonly ThreadComment[];
  /** How many comments there are, of which `comments` has the first ones. */
  readonly commentCount: number;
  /** The id of the review that began it. */
  readonly review?: string;
}

/** Whether the user has read a file, by GitHub's word; `dismissed` when it changed since. */
export type FileViewed = 'viewed' | 'unviewed' | 'dismissed';

/** How far the files of a pull request were read from their end. */
export interface FilesFromEnd {
  /** The cursor of the first of them; missing before any was read. */
  readonly before?: string;
  /** The path of that file. */
  readonly reached?: string;
  /** The path of the last file that was read from the start. */
  readonly until?: string;
}

/** Where the rest of a pull request begins, for `morePull`. */
export interface PullNext {
  readonly files?: string;
  readonly threads?: string;
  /** Missing when the files are read from the start alone. */
  readonly fromEnd?: FilesFromEnd;
}

/** Some of the files and conversations of a pull request. */
export interface PullPieces {
  /** By path. A file is missing until its page was read. */
  readonly viewed: ReadonlyMap<string, FileViewed>;
  readonly threads: readonly PullThread[];
  /** Missing once all are read. */
  readonly next?: PullNext;
}

/** Everything that a review begins with, from one question. */
export interface OpenedPull extends PullPieces, PullReview {
  readonly facts: PullFacts;
  /** By which GitHub knows it when something is written. */
  readonly id: string;
  /** The login of the user whose token asked. */
  readonly viewer: string;
  /** That user wrote it. */
  readonly isMine: boolean;
  /** Missing when the account is gone. */
  readonly author?: string;
  /**
   * The name of its branch. Whoever made it chose it, so git gets it only behind a fixed beginning such as `refs/heads/`, or
   * through a form that checks names.
   */
  readonly branch: string;
  /** The branch is in another repository, so that one of its name here is not the same. */
  readonly isFromFork: boolean;
  /** The branch was deleted, or is one of a fork that the token may not see. */
  readonly isBranchGone: boolean;
  /** In Unix seconds. */
  readonly updatedAt: number;
  readonly commits: number;
  /** The description as GitHub made HTML of it. Untrusted. */
  readonly bodyHtml: string;
  /** What the server cannot tell, so that its absence says nothing. */
  readonly missing: readonly PullPart[];
}

/** Which pull requests a list has. */
export interface PullListKind {
  /** Those whose review is asked of the user, the user's own, or all. */
  readonly whose: 'requested' | 'mine' | 'all';
  readonly state: 'open' | 'merged' | 'closed';
}

/** One page of a list. */
export interface PullList extends PullPage {
  /** The login of the user whose token asked. */
  readonly viewer: string;
  /** How many there are of each kind in the same state; only with the first page. */
  readonly counts?: Readonly<Record<PullListKind['whose'], number>>;
}
