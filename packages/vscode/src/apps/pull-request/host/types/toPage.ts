import type { FilesView } from '#vscode/tools/page-kit';

/** Whose pull requests a list has: those whose review is asked of the user, their own, or all. */
export type Whose = 'requested' | 'mine' | 'all';
export type PullState = 'open' | 'merged' | 'closed';
/** What a review says of the whole. */
export type Verdict = 'comment' | 'approve' | 'request-changes';

/**
 * Whether the user has read a file. `dismissed` says that it changed since, by GitHub or because a tick that was not sent
 * yet was made for another content. `unknown` until GitHub told it, or where its server cannot.
 */
export type Viewed = 'viewed' | 'unviewed' | 'dismissed' | 'unknown';

/** What the server of GitHub cannot tell, as an older one of an enterprise. */
export type Missing = 'viewed' | 'threads' | 'checks';

/** A sentence for the user, and what can be done about it. */
export interface Told {
  readonly kind: 'note' | 'warning' | 'problem';
  /** Written by the extension; words of git or GitHub in it are a text and nothing more. */
  readonly text: string;
  readonly act?: 'retry' | 'signIn' | 'repository';
}

/** A row of the list. Titles and names are written by others. */
export interface PullRow {
  readonly number: number;
  readonly title: string;
  /** Missing for an account that is gone. */
  readonly author?: string;
  /** In Unix seconds. */
  readonly updatedAt: number;
  readonly state: PullState;
  /** Missing until the marks are here, and where nobody decided anything. */
  readonly decision?: 'approved' | 'changes-requested' | 'review-required';
  /** Missing until the marks are here, and where nothing is checked. */
  readonly checks?: 'passed' | 'failed' | 'pending' | 'unknown';
  /** How many ticks and comments of it were not sent yet, and the form among them when it says something. */
  readonly unsent: number;
}

/** What is told of one pull request above its files. */
export interface PullAbout extends PullRow {
  /** By which GitHub knows it, and no other one: another repository has the same numbers. */
  readonly id: string;
  /** The names of both branches. */
  readonly branch: string;
  readonly base: string;
  /** The user wrote it, so that a review of it can only comment. */
  readonly isMine: boolean;
  readonly files: number;
  readonly additions: number;
  readonly deletions: number;
  readonly commits: number;
  /** The description as GitHub made HTML of it. It is untrusted: the page builds its own elements from it. */
  readonly bodyHtml: string;
  readonly missing: readonly Missing[];
}

/** The first step: the list, and one of its pull requests beside it. */
export interface ListShown {
  /** Missing while none is known. */
  readonly repository?: string;
  /** Missing until the user asked for a list. */
  readonly whose?: Whose;
  readonly state: PullState;
  readonly counts?: Readonly<Record<Whose, number>>;
  readonly rows: readonly PullRow[];
  /**
   * The rows are told first, and again once the decisions and the checks are known. Their place is kept free meanwhile.
   * `failed` leaves it empty.
   */
  readonly marks: 'waiting' | 'here' | 'failed';
  readonly hasMore: boolean;
  readonly isLoading: boolean;
  readonly told?: Told;
  /** Also why a pull request did not open that a hover or a line led to. */
  readonly preview?:
    | PullAbout
    | { readonly loading: number }
    | { readonly number: number; readonly told: Told };
}

export interface CommitRow {
  readonly id: string;
  readonly title: string;
  readonly author: string;
  /** In Unix seconds. */
  readonly at: number;
}

/** The second step, without its files. */
export interface PullShown {
  readonly about: PullAbout;
  /** The oldest first. */
  readonly commits: readonly CommitRow[];
  readonly told: readonly Told[];
  /** What is shown was known before, and is asked for again. */
  readonly isRenewing: boolean;
  /**
   * The commits that are shown are not the newest, for comments wait for them or the newest are not read yet. A review is
   * sent for those that are shown, and the ticks stay.
   */
  readonly isBehind: boolean;
  /** The id of the commit that is picked, whose files are told; empty for all changes. */
  readonly of: string;
}

export interface FileRow {
  readonly path: string;
  /** Added, modified, deleted, renamed, or of another type. */
  readonly kind: 'A' | 'M' | 'D' | 'R' | 'T';
  /** Lines; missing for a file that has none, as a picture. */
  readonly added?: number;
  readonly removed?: number;
  readonly viewed: Viewed;
  /** How many conversations it has. */
  readonly threads: number;
  /** Whether there is something to compare. */
  readonly hasText: boolean;
}

/** A filter of the setting `plumbline.pullRequest.filters`. */
export interface FilterShown {
  readonly name: string;
  readonly isOn: boolean;
  /** How many files it hides, once that is known. */
  readonly hidden?: number;
  readonly isApplying?: true;
  /** Why it cannot be used, or what it could not judge. */
  readonly told?: string;
}

/** What became of a press on `send`. */
export interface SendEnd {
  /** The id of the commit for which a review arrived. */
  readonly review?: string;
  /** How many files GitHub has marked. */
  readonly marks: number;
  /** How many comments and ticks still wait, and the form among them when it says something. The form closes at none. */
  readonly left: number;
  /**
   * The head is another commit than the one that was read, or than that of `review`. So many ticks were not sent for it, which
   * can be none. It is shown by itself, unless comments still wait.
   */
  readonly newHead?: { readonly marksLeft: number };
  /** While a review from before can still arrive: from when on `send` can be pressed again, in Unix seconds. */
  readonly again?: number;
  /**
   * Why not all arrived. It is missing when all that could go did, which is nothing for ticks alone with a `newHead`. It says
   * itself that nothing was sent, when that is so.
   */
  readonly told?: Told;
}

/** The button for the branch of the pull request. The names are the short ones of branches, or the short id of a commit. */
export type BranchButton =
  | { readonly act: 'switch'; readonly to: string }
  | {
      readonly act: 'back';
      readonly to: string;
      /** Set when `to` is a commit, since the user came from no branch. */
      readonly isCommit?: true;
      /** What is checked out, which can have another name here than on GitHub. */
      readonly on: string;
    }
  /** The branch is checked out, and nothing is known to go back to. */
  | { readonly act: 'none'; readonly on: string };

/** Everything the page is told. What it is told last of a kind takes the place of what it was told before. */
export type ToPage =
  /** Shows the first step. The files and the comparison of a pull request that was shown before are none any more. */
  | { readonly kind: 'list'; readonly list: ListShown }
  /** Shows the second step. */
  | { readonly kind: 'pull'; readonly pull: PullShown }
  /** Told before the first `pull`, and when the settings change. */
  | { readonly kind: 'files-view'; readonly filesView: FilesView }
  | {
      readonly kind: 'files';
      /** The id of a commit, or nothing for all changes. */
      readonly of: string;
      /** The commit that has the files as they are shown, for `tick`; empty when they could not be read. */
      readonly head: string;
      readonly files: readonly FileRow[];
      /** The places in `files` of those that filters hide. */
      readonly hidden: readonly number[];
      readonly filters: readonly FilterShown[];
      /** Why they could not be read; there are none then. */
      readonly told?: Told;
    }
  /** The comparison in front; without a path none of this pull request is. */
  | { readonly kind: 'opened'; readonly of: string; readonly path?: string }
  /** What was not sent yet: ticks by path, and the number of comments by path. */
  | {
      readonly kind: 'unsent';
      readonly ticks: Readonly<Record<string, boolean>>;
      readonly comments: Readonly<Record<string, number>>;
    }
  /** What is checked out in the worktree of the pull request. It is told anew when that changes, whoever changed it. */
  | {
      readonly kind: 'branch';
      /** Missing while it is not known. */
      readonly button?: BranchButton;
      readonly isSwitching: boolean;
      /** Why the last press did not do all that it should. */
      readonly told?: Told;
    }
  /** Whether something of this pull request is on its way to GitHub. */
  | { readonly kind: 'sending'; readonly isOn: boolean }
  /**
   * What the form of the pull request of the `pull` before it is to hold. It is told only when that is something else than
   * what the page said last, so the page always takes it.
   */
  | {
      readonly kind: 'draft';
      /** Names this telling, for `draft` and `send` of the page. */
      readonly turn: number;
      readonly verdict: Verdict;
      readonly message: string;
    }
  /** What became of a press on `send`. It only tells: the form is emptied by `draft`, and nothing is wrong when it is missed. */
  | ({ readonly kind: 'sent' } & SendEnd);
