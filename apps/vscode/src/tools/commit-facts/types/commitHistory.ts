import type {
  BlameError,
  CommitInfoReader,
} from '@plumbline/core/tools/blame-engine';
import type {
  CommitFiles,
  CommitFilesOptions,
  CommittedLines,
  FileHistory,
  LineDiff,
  LineHistory,
  LineHistoryOptions,
  LineOrigin,
  LinePlace,
  PresentLines,
} from '@plumbline/core/tools/blame-engine/history';
import type { GitError, Result, Sha } from '@plumbline/core/tools/git';
import type { RepoWorktree } from '@plumbline/core/tools/repo';
import type { RevisionSource } from '#vscode/tools/revisions';

/** Reads what commits did, through the git runner; the extension wires it. */
export type CommitHistory = RevisionSource['history'] & {
  list(
    wt: RepoWorktree,
    head: Sha,
    path: Uint8Array,
    limit: number,
    options?: {
      readonly background?: boolean;
      readonly signal?: AbortSignal;
    },
  ): Promise<Result<FileHistory, GitError>>;
  /** Lists what a commit changed against its first parent, at most `limit` files. */
  readFiles(
    wt: RepoWorktree,
    commit: Sha,
    limit: number,
    options?: CommitFilesOptions,
  ): Promise<Result<CommitFiles, GitError>>;
  /**
   * Lists the commits that changed any of some lines in the background, at most `limit`, back from a
   * commit: one line from that of blame, several from `HEAD`.
   */
  readLines(
    wt: RepoWorktree,
    place: LinePlace,
    limit: number,
    options: Pick<LineHistoryOptions, 'signal' | 'onEntries'>,
  ): Promise<Result<LineHistory, GitError>>;
  /**
   * Finds which lines of `HEAD` some lines of a document are, in the background; none when none of them
   * is committed. The path is that of `HEAD`, which `readLines` needs with them.
   */
  readCommittedLines(
    wt: RepoWorktree,
    lines: PresentLines,
    signal?: AbortSignal,
  ): Promise<Result<CommittedLines | undefined, BlameError>>;
  /** Reads a commit's whole message in the background. */
  readBody(
    wt: RepoWorktree,
    commit: Sha,
    signal?: AbortSignal,
  ): Promise<Result<string, GitError>>;
  /** Reads a line before and after its commit in the background; none when no change has it. */
  readLineDiff(
    wt: RepoWorktree,
    origin: LineOrigin,
    signal?: AbortSignal,
  ): Promise<Result<LineDiff | undefined, GitError>>;
  /** Finds a commit of this repository by an id of 7 digits or more, in the background. */
  resolveCommitId(
    wt: RepoWorktree,
    id: string,
    signal?: AbortSignal,
  ): Promise<Result<Sha | undefined, GitError>>;
};

/** Where everything about a commit is read from. */
export interface CommitSources {
  readonly commits: CommitInfoReader;
  readonly history: CommitHistory;
}
