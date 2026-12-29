import type { QUESTION } from '../constants/questions';
import type { Result, Sha } from '#core/tools/git';
import type { ApiHost, AuthSource } from './auth';
import type { PullReview } from './pullRequests';
import type {
  OpenedPull,
  PullList,
  PullListKind,
  PullNext,
  PullPieces,
} from './openedPull';
import type { GithubRepository } from './remote';
import type { RequestStop } from './requestStop';
import type { Writing } from './writing';

/** A pull request GitHub names for a commit. */
export interface PullRequestRef {
  readonly number: number;
  readonly state: 'open' | 'closed' | 'merged';
  /** When it was merged, in Unix seconds; only for `merged`. */
  readonly mergedAt?: number;
  /** As its author wrote it, cut at a limit; missing when the answer had none. */
  readonly title?: string;
  /** In Unix seconds, as `closedAt`; missing when the answer did not tell. */
  readonly createdAt?: number;
  /** When it was closed or merged. */
  readonly closedAt?: number;
  /** The branch it was opened against. */
  readonly baseRef: string;
  /** The repository it lives in, by GitHub's present name; for a fork, the upstream. */
  readonly repository: Pick<GithubRepository, 'owner' | 'repo'>;
}

/** Everything GitHub said about one commit; no pull request is chosen (card `gh-7`). */
export interface CommitPulls {
  readonly commit: Sha;
  /** Whether the asked repository has the commit; without it `pulls` says nothing. */
  readonly known: boolean;
  /** Whether `pulls` holds all of them; `false` when the reading stopped at a limit. */
  readonly complete: boolean;
  readonly pulls: readonly PullRequestRef[];
  /**
   * The address of the picture of the commit's author, without a size; `?s=<pixels>` asks for
   * one. Missing when the answer had none that is GitHub's, as with REST.
   */
  readonly authorPicture?: string;
  /** Whether the picture is missing because it was refused, which does not say that there is none. */
  readonly isPictureRefused?: true;
}

/** The pull requests among some numbers of a repository. */
export interface NumberedPulls {
  /** In the order asked, without the numbers that are no pull request. */
  readonly pulls: readonly PullRequestRef[];
  /** Those GitHub says are none: the number of an issue, or of nothing. */
  readonly noPulls: readonly number[];
}

/** The answer to one lookup. */
export interface PullsAnswer {
  readonly commits: readonly CommitPulls[];
  /** The asked repository's default branch, when the same answer told it. */
  readonly defaultBranch?: string;
}

/** Why a lookup gave no answer; none of these means "no pull request". */
export type GithubFailure =
  /** No token, a token GitHub refused twice, or one that may not see the repository. */
  | { readonly kind: 'auth-required' }
  /** GitHub asked to wait; the fields are absent when it did not say for how long. */
  | {
      readonly kind: 'rate-limited';
      /** For so many seconds from now. */
      readonly retryAfter?: number;
      /** Until this time, in Unix seconds by GitHub's clock. */
      readonly resetAt?: number;
    }
  /** No usable answer: a server error, a network error by its code, or a bad body. */
  | { readonly kind: 'failed'; readonly reason: string }
  | { readonly kind: 'cancelled' };

/** The name of a question to GitHub. */
export type Question = (typeof QUESTION)[keyof typeof QUESTION];

/** What one finished request may leave in the log: no address, header or body. */
export interface RequestEnd {
  readonly question: Question;
  readonly durationMs: number;
  /** The status of the last response, when one came. */
  readonly status?: number;
  /** The kind of the failure that the lookup has of it, when there was one: a good status alone is no success. */
  readonly failure?: GithubFailure['kind'];
}

/** Lookups on GitHub, and the way to send a review there. */
export interface GithubClient {
  /** Asks for the pull requests of one commit, with REST. */
  pullsOfCommit(
    repository: GithubRepository,
    commit: Sha,
    stop?: RequestStop,
  ): Promise<Result<PullsAnswer, GithubFailure>>;
  /**
   * Asks for the pull requests of several commits in one GraphQL request, and in further
   * ones only for the commits whose pull requests did not fit.
   */
  pullsOfCommits(
    repository: GithubRepository,
    commits: readonly Sha[],
    stop?: RequestStop,
  ): Promise<Result<PullsAnswer, GithubFailure>>;
  /** Asks which of some numbers are pull requests, in one GraphQL request. */
  pullsByNumber(
    repository: GithubRepository,
    numbers: readonly number[],
    stop?: RequestStop,
  ): Promise<Result<NumberedPulls, GithubFailure>>;
  /**
   * Asks for a page of a list, the latest change first; the first one with the numbers of the other lists.
   * @param after - The `next` of the page before.
   */
  pulls(
    repository: GithubRepository,
    kind: PullListKind,
    after?: string,
    signal?: AbortSignal,
  ): Promise<Result<PullList, GithubFailure>>;
  /**
   * Asks what reviewers and checks say of several pull requests, in one request. One that is refused is left out.
   * @param parts - Which of the two; both by default.
   */
  pullMarks(
    repository: GithubRepository,
    numbers: readonly number[],
    signal?: AbortSignal,
    parts?: readonly (keyof PullReview)[],
  ): Promise<Result<ReadonlyMap<number, PullReview>, GithubFailure>>;
  /**
   * Asks for all that a review begins with, in one request; `undefined` when there is no such pull request. A second one
   * goes only to a server that did not know a part of it, once for each host.
   */
  openedPull(
    repository: GithubRepository,
    number: number,
    signal?: AbortSignal,
  ): Promise<Result<OpenedPull | undefined, GithubFailure>>;
  /** Asks for the next hundred files and conversations, in one request. */
  morePull(
    repository: GithubRepository,
    number: number,
    next: PullNext,
    signal?: AbortSignal,
  ): Promise<Result<PullPieces, GithubFailure>>;
  /**
   * Asks who would write to a pull request and which commit is its head, in one request; `undefined` when there is no such
   * pull request. Only the answer can write.
   * @param author - Also asks for the last reviews of this account.
   */
  openWriting(
    repository: GithubRepository,
    number: number,
    author?: string,
  ): Promise<Result<Writing | undefined, GithubFailure>>;
  /** Where the token in use for a host came from. */
  authSource(api: ApiHost): AuthSource | undefined;
  /**
   * Reads the token of a host that is not known to be GitHub, as a lookup would, and keeps it.
   * @param host - The name that a remote has.
   * @returns Whether it is a GitHub Enterprise server that `gh` is signed in to. Nothing is sent to it.
   */
  isSignedInTo(host: string): Promise<boolean>;
  /** Shows VS Code's sign-in dialog; for the user's sign-in command only. */
  signIn(api: ApiHost): Promise<AuthSource | undefined>;
  /** Forgets the tokens, so the next request reads them again. */
  forgetTokens(): void;
  /** Reads the tokens VS Code gave, or did not have, again; call it when its sign-ins change. */
  sessionsChanged(): void;
  /** Looks for the missing tokens again, since nothing tells of a sign-in with `gh`. */
  retryMissingTokens(): void;
  /** Ends the lookups still running, and refuses later ones. */
  dispose(): void;
}
