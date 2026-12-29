import type { CommitFiles } from '@plumbline/core/tools/blame-engine/history';
import type { Html } from '@plumbline/core/tools/safe-text';
import type { Sha } from '@plumbline/core/tools/git';
import type { RepoWorktree } from '@plumbline/core/tools/repo';
import type { ActName } from './pageMessage';

/** What `Commit Details` would show of a commit now. */
export interface CommitPiece {
  readonly html: Html;
  /** Missing until they are read, and when they could not be. */
  readonly files?: CommitFiles;
  readonly areFilesRead: boolean;
}

/** A commit that another page shows with a piece of `Commit Details`. */
export interface OpenedCommit {
  /**
   * Does what a button in the last piece names, with the commit that the host shows.
   * @param at - Which one of several, as the button says.
   */
  act(name: ActName, at?: number): Promise<void>;
  /** The page shows it no longer. */
  dispose(): void;
}

/** Gives pages of other modules what `Commit Details` shows, so that a commit is told of in one way. */
export interface CommitPieces {
  /**
   * Reads a commit, looks up its pull request as for the cursor line, and tells of it again whenever more is
   * known. One is open at a time: another one ends it.
   * @param onPiece - Called first when the names and the message are there, never before this returns.
   */
  open(
    worktree: RepoWorktree,
    commit: Sha,
    onPiece: (piece: CommitPiece) => void,
  ): OpenedCommit;
  /** Reads the open one again if it is of this worktree, whose repository may answer otherwise now. */
  forget(worktree: RepoWorktree): void;
}
