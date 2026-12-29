import type {
  GithubRepository,
  OpenedPull,
  PullListKind,
  PullReview,
  PullSummary,
  PullThread,
} from '@plumbline/core/tools/github';
import type { Sha } from '@plumbline/core/tools/git';
import type {
  ChangedFile,
  PullDiff,
  PullDiffFailure,
} from '@plumbline/core/features/pull-request/diff';
import type { ListedCommit, RepoWorktree } from '@plumbline/core/tools/repo';
import type { ListShown } from './toPage';

/** A repository on GitHub and the remote that leads to it. */
export interface Place {
  readonly worktree: RepoWorktree;
  readonly remote: string;
  readonly repository: GithubRepository;
}

/** A failure without a reason to tell: something threw. */
export interface Unexpected {
  readonly kind: 'unexpected';
}

/** Why there is nothing to show, or less than there should be. */
export type Problem =
  | {
      readonly kind: 'github';
      readonly circumstance: 'auth-required' | 'unreachable';
      readonly host: string;
      /** When GitHub's limit ends, in Unix seconds. */
      readonly limitedUntil?: number;
    }
  | {
      readonly kind: 'remote';
      readonly circumstance:
        'remote-undecided' | 'host-undecided' | 'unsupported-host';
      readonly host?: string;
    }
  | { readonly kind: 'no-worktree' | 'no-github-remote' }
  | { readonly kind: 'git-sign-in' | 'git-host-key'; readonly host: string }
  | Unexpected
  | Exclude<
      PullDiffFailure,
      {
        readonly kind: 'github' | 'git-sign-in' | 'git-host-key' | 'cancelled';
      }
    >;

/** The list as it is known. */
export interface ListState {
  /** Missing until the user asked for one. */
  readonly kind?: PullListKind;
  readonly place?: Place;
  /** Every repository the user may choose: those of the listed worktree first, then the others of the window. */
  readonly places: readonly Place[];
  readonly pulls: readonly PullSummary[];
  /** The login of the user whose lists these are. */
  readonly viewer?: string;
  /** How many each list has in the state that is shown. */
  readonly counts?: NonNullable<ListShown['counts']>;
  /** Whether `reviews` has what there is of `pulls`. */
  readonly marks: ListShown['marks'];
  readonly reviews: ReadonlyMap<number, PullReview>;
  /** Asks for the next page. */
  readonly next?: string;
  readonly isLoading: boolean;
  readonly problem?: Problem;
}

/** What became of a filter that is on: how many files it hides, or why it cannot be used. */
export type FilterOutcome =
  | {
      readonly hidden: number;
      /**
       * The files that it leaves because their comments could not be judged; missing when there are none. Files in a
       * language without a parser are not counted: there can be many, and none of them is looked for.
       */
      readonly unjudged?: number;
    }
  | { readonly problem: Problem };

/** Two commits and the files they differ in. */
export interface Comparison {
  /** The id of a commit of the pull request, or nothing for all of its changes. */
  readonly of: string;
  /** Missing when nothing was before `head`. */
  readonly base?: Sha;
  readonly head: Sha;
  readonly files: readonly ChangedFile[];
}

/** The files of a comparison after the filters. */
export interface JudgedFiles {
  readonly comparison: Comparison;
  /** The files all the filters leave. */
  readonly visible: readonly ChangedFile[];
  /** The filters that `visible` follows, by name, which lags behind a press. */
  readonly applied: ReadonlyMap<string, FilterOutcome>;
}

/** What a window remembers of a pull request that was opened in it. */
export interface KnownPull {
  readonly opened?: OpenedPull;
  readonly diff?: PullDiff;
  /** The oldest first. */
  readonly commits?: readonly ListedCommit[];
  /**
   * The conversations of a new answer whose last page is not read yet; `opened` has those of the answer before until then.
   * They have no number by which the two could be joined.
   */
  readonly arriving?: readonly PullThread[] | undefined;
}

/** The pull request that is shown. */
export interface OpenState extends KnownPull {
  readonly place: Place;
  readonly number: number;
  /** What is shown was known before, and is asked for again. */
  readonly isRenewing: boolean;
  /** Whose files are shown, as in `Comparison`. */
  readonly of: string;
  readonly judged?: JudgedFiles;
  /** What failed, by what the user misses for it. */
  readonly problems: {
    readonly opening?: Problem;
    readonly files?: Problem;
    readonly commits?: Problem;
    readonly pages?: Problem;
  };
}

/** A named set of rules the user can turn on. */
export interface Filter {
  readonly name: string;
  /** The paths to hide; a file that either this or `hideCommentOnly` hides is hidden. */
  readonly exclude: readonly string[];
  /** Hides the files that differ in comments and empty lines alone. */
  readonly hideCommentOnly?: true;
}
