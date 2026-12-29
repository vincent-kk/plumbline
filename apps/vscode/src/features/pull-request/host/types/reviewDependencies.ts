import type { GitError, Result, Sha } from '@plumbline/core/tools/git';
import type {
  Candidates,
  GithubClient,
  GithubFailure,
  GithubRepository,
  PullFacts,
  PullList,
  PullListKind,
  readPullUrl,
} from '@plumbline/core/tools/github';
import type { CommitFiles } from '@plumbline/core/tools/blame-engine/history';
import type { FilesView } from '#vscode/tools/page-kit';
import type { Html } from '@plumbline/core/tools/safe-text';
import type {
  AskedPull,
  ChangedFile,
  CommentJudge,
  LineRange,
  openPullDiff,
  PullDiffFailure,
} from '@plumbline/core/features/pull-request/diff';
import type { ListedCommit, RepoWorktree } from '@plumbline/core/tools/repo';
import type * as vscode from 'vscode';
import type { Checkout } from './checkout';
import type { Comparison, Filter } from './review';
import type { UnsentFiles } from './unsent';

/** What the reviewer uses; the extension wires each one, so this module starts no git itself. */
export interface ReviewDependencies {
  /** Holds what the page may load: its script and the icon font. */
  readonly folder: () => vscode.Uri;
  /** What the page looks like, which its own module says. */
  readonly style?: Html;
  readonly signIn: () => Promise<void>;
  /**
   * The worktree of the active file, else the one found last, else of the first folder with one;
   * or git's failure.
   */
  readonly currentWorktree: () => Promise<
    Result<RepoWorktree | undefined, GitError>
  >;
  /** Every worktree of the window that is on the disk, that of the file in front first. */
  readonly worktrees: () => Promise<readonly RepoWorktree[]>;
  readonly readCandidates: (
    wt: RepoWorktree,
  ) => Promise<Result<Candidates, GitError>>;
  readonly readPullUrl: (text: string) => ReturnType<typeof readPullUrl>;
  readonly listPulls: (
    kind: PullListKind,
    repository: GithubRepository,
    after: string | undefined,
    signal: AbortSignal,
  ) => Promise<Result<PullList, GithubFailure>>;
  /** Asks what reviewers and checks say of the rows of a list. */
  readonly pullMarks: GithubClient['pullMarks'];
  readonly openedPull: GithubClient['openedPull'];
  readonly morePull: GithubClient['morePull'];
  /** Gives the way to send a review, for a press on `send` alone. */
  readonly openWriting: GithubClient['openWriting'];
  /** Whether the user trusts the workspace; nothing is sent from another one. */
  readonly mayWrite: () => boolean;
  /**
   * Fetches and compares the commits of a pull request.
   * @param askFacts - Called again when the head moved meanwhile.
   */
  readonly openDiff: (
    pull: AskedPull,
    askFacts: () => Promise<Result<PullFacts | undefined, GithubFailure>>,
    signal: AbortSignal,
  ) => ReturnType<typeof openPullDiff>;
  readonly listCommits: (
    wt: RepoWorktree,
    base: Sha,
    head: Sha,
    signal: AbortSignal,
  ) => Promise<Result<readonly ListedCommit[], GitError>>;
  readonly commitFiles: (
    wt: RepoWorktree,
    commit: Sha,
    signal: AbortSignal,
  ) => Promise<Result<CommitFiles, GitError>>;
  /** Finds the worktree of a folder again that a tab names, which can be gone. */
  readonly worktreeAt: (root: string) => Promise<RepoWorktree | undefined>;
  /** Reads the files in which two commits differ that are here already. */
  readonly changesBetween: (
    wt: RepoWorktree,
    span: { readonly base: Sha; readonly head: Sha },
    signal: AbortSignal,
  ) => Promise<Result<readonly ChangedFile[], GitError>>;
  /** Reads the lines of the new side of a file on which GitHub takes a comment. */
  readonly changedLines: (
    wt: RepoWorktree,
    file: ChangedFile,
  ) => Promise<Result<readonly LineRange[], GitError>>;
  /** Keeps on this machine what the user did and did not send. */
  readonly unsent: UnsentFiles;
  readonly visibleFiles: (
    wt: RepoWorktree,
    comparison: Comparison & { readonly base: Sha },
    rules: readonly string[],
    signal: AbortSignal,
  ) => Promise<Result<readonly ChangedFile[], PullDiffFailure>>;
  /** Judges the comments of changed files; nothing is dimmed without it. */
  readonly comments?: Pick<
    CommentJudge,
    'judge' | 'judgeAll' | 'withoutComments'
  >;
  /** Checks out the branch of a pull request. */
  readonly checkout: Checkout;
  /** The filters of the settings for a worktree's folder, read at every use. */
  readonly filters: (wt: RepoWorktree) => readonly Filter[];
  /** How files are shown, which the settings say. */
  readonly filesView: () => FilesView;
  readonly keepFilesView: (isList: boolean) => void;
  /** The present, in Unix seconds. */
  readonly nowSeconds: () => number;
}
