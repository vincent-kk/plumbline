import type { Circumstance, Landing } from '@plumbline/tools/pr-trace';
import type { LineRange } from './command';

/** One pull request, by what is known of it. */
export interface ToldPull {
  readonly number: number;
  readonly url?: string;
  readonly title?: string;
  readonly state?: 'open' | 'closed' | 'merged';
}

/** Why nothing better is known: what the tracer tells, or what the program finds out besides. */
export type Reason =
  | Circumstance
  /** git gave no answer about the commit. */
  | 'git-failed'
  /** A shallow clone ends at the commit, so its lines can be from an older one. */
  | 'history-cut'
  /** There is no remote, or none that has the commit and whose address could be one of GitHub. */
  | 'no-github-remote';

/** What is known of the pull request of a commit. */
export interface PullAnswer {
  /**
   * `confirmed` and `open` come from GitHub, `none` too: it names none that is open or merged, and one that was closed is in `pull`.
   * `unconfirmed` comes from the title of the commit or of a merge. `unknown` has a reason in `why`.
   */
  readonly certainty: 'confirmed' | 'open' | 'none' | 'unconfirmed' | 'unknown';
  readonly pull?: ToldPull;
  /** Further ones that contain the commit. */
  readonly others?: readonly ToldPull[];
  /** Why there is no answer, or no better one. */
  readonly why?: Reason;
}

/** A commit by what a reader knows it by. */
export interface ToldCommit {
  readonly id: string;
  readonly author: string;
  /** When its author wrote it, in the form of ISO 8601. */
  readonly date: string;
  readonly title: string;
}

/** The commits of one pull request, or those for which the same is known. */
export interface PullGroup<
  C extends ToldCommit = ToldCommit,
> extends PullAnswer {
  readonly commits: readonly C[];
}

/** A commit with the lines that are its own. */
export interface CommitOfLines extends ToldCommit {
  readonly lines: readonly LineRange[];
}

/** The answer of `trace`. */
export interface TraceAnswer {
  readonly file: string;
  readonly lines: LineRange;
  readonly groups: readonly PullGroup<CommitOfLines>[];
  /** Lines that are in no commit yet. */
  readonly uncommitted: readonly LineRange[];
}

/** The answer of `pulls`. */
export interface PullsAnswer {
  readonly groups: readonly PullGroup[];
  /** Whether there are more commits than are told. */
  readonly isCut: boolean;
  /** Whether the end of a shallow clone can make a range wrong, so that commits are missing or too many. */
  readonly isShallow: boolean;
}

/** How one commit came into a branch. */
export interface LandedCommit extends ToldCommit, Landing {
  readonly pull: PullAnswer;
}

/** The answer of `landed`. */
export interface LandedAnswer {
  readonly into: string;
  readonly commits: readonly LandedCommit[];
  /** Whether there are more commits than are told. */
  readonly isCut: boolean;
  /**
   * Whether the end of a shallow clone can make the answer wrong: a commit is `absent`, the branch is cut off before a merge that is told,
   * or a range is wrong.
   */
  readonly isShallow: boolean;
}
