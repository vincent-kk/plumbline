import type { CommitFile } from '@plumbline/tools/blame-engine/history';
import type { GitError, Sha, Worktree } from '@plumbline/tools/git';
import type {
  GithubFailure,
  GithubRepository,
  PullFacts,
} from '@plumbline/tools/github';

/** The pull request the user opened. */
export interface AskedPull {
  readonly wt: Worktree;
  /** The remote its commits come from; it points to `repository`. */
  readonly remote: string;
  readonly repository: GithubRepository;
  readonly number: number;
}

/** One file the pull request changes. Its old side is that of the base, not of a parent. */
export type ChangedFile = CommitFile;

/** How much a diff changes. */
export interface ChangeCounts {
  readonly files: number;
  readonly additions: number;
  readonly deletions: number;
}

/** The diff a pull request proposes. */
export interface PullDiff {
  readonly facts: PullFacts;
  /** The commit the head is compared with. */
  readonly base: Sha;
  readonly files: readonly ChangedFile[];
  /** Present when GitHub counts other files or lines than git does here. */
  readonly differs?: {
    readonly here: ChangeCounts;
    readonly github: ChangeCounts;
  };
  /** Present when `base` is one of several, so that changes of the base branch may be shown. */
  readonly severalBases?: true;
}

/** Why there is no diff; none of these holds a text of git or GitHub. */
export type PullDiffFailure =
  | { readonly kind: 'github'; readonly failure: GithubFailure }
  | { readonly kind: 'no-such-pull' }
  /** git, not the extension, could not sign in to the host. */
  | { readonly kind: 'git-sign-in' }
  /** `ssh` has not met the host and could not ask whether to trust its key. */
  | { readonly kind: 'git-host-key' }
  /** The host did not answer git, or not in a way that tells more. */
  | { readonly kind: 'fetch-failed' }
  | { readonly kind: 'head-not-found' }
  /** `isShallow` when the clone is one, so that the base can lie before its end. */
  | { readonly kind: 'base-not-found'; readonly isShallow?: true }
  /** A rule of a filter that is no path inside the repository. */
  | { readonly kind: 'rule-refused' }
  /** A rule of a filter that git would take and never match. */
  | { readonly kind: 'rule-unsupported' }
  | { readonly kind: 'git'; readonly reason: GitError['kind'] }
  | { readonly kind: 'cancelled' };
