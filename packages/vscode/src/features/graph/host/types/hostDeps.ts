import type { Memento } from 'vscode';
import type { CommitInfoReader } from '@plumbline/core/tools/blame-engine';
import type { CommitFile } from '@plumbline/core/tools/blame-engine/history';
import type { CommitPieces } from '#vscode/features/commit-details';
import type { PullRequests } from '#vscode/tools/pull-words';
import type { FilesView } from '#vscode/tools/page-kit';
import type { GraphActions } from '@plumbline/core/features/graph/actions';
import type {
  GitError,
  GitRunner,
  Result,
  Sha,
} from '@plumbline/core/tools/git';
import type { SystemKind } from '@plumbline/core/tools/platform';
import type {
  RepoChange,
  RepoWorktree,
  WorktreeWatch,
} from '@plumbline/core/tools/repo';
import type { Note, NoteAct } from './note';

/** What the host has VS Code do. */
export interface HostWindow {
  readonly kind: SystemKind;
  /** The program of the terminal that the user has by default. */
  shell(): string;
  /** Gives the real paths of the files whose text in an editor is not saved. */
  unsavedFiles(): Promise<readonly string[]>;
  /** Opens a terminal in a folder with a command in it that the user has to start. */
  openTerminal(folder: string, command: string): void;
  /**
   * Shows a note until the user puts it away or VS Code hides it.
   * @returns What the page is to do for the button that was pressed; nothing for a copy, which is done by then.
   */
  notify(note: Note): Promise<Exclude<NoteAct, { kind: 'copy' }> | undefined>;
  /** Brings the page into sight. */
  reveal(): void;
}

/** The worktrees of the window. */
export interface FoundWorktrees {
  /** The one to begin with first. */
  readonly worktrees: readonly RepoWorktree[];
  /** Why git could not tell of another one that the window may have. */
  readonly error?: GitError['kind'];
}

/** What the host stands on. */
export interface HostDeps {
  /** Reads, in background calls. */
  readonly runner: GitRunner;
  /**
   * Gives a number that was not given before in this window: to a graph, a preview, a run and a list. So
   * none of them is taken for that of another repository.
   */
  readonly nextNumber: () => number;
  /** Watches a worktree, behind the gate that tells once of an operation. */
  readonly watch: (
    wt: RepoWorktree,
    on: (change: RepoChange) => void,
    onIndex: () => void,
  ) => WorktreeWatch;
  /** Reads who made a commit, and its title; it remembers them. */
  readonly commits: CommitInfoReader;
  /** The pull requests of commits, as the lenses know them. */
  readonly pullRequests: PullRequests;
  /** Changes repositories; one for the window, since it remembers the last rewrite. */
  readonly actions: GraphActions;
  /** Tells of a commit as `Commit Details` does. */
  readonly commitPieces: CommitPieces;
  /** Lists the files that two commits differ in, for a press of the user: git may fetch for it. */
  readonly compare: (
    wt: RepoWorktree,
    older: Sha,
    newer: Sha,
    signal: AbortSignal,
  ) => Promise<Result<readonly CommitFile[], GitError>>;
  /** Keeps what the user chose over the life of a window, on this machine alone. */
  readonly store: Pick<Memento, 'get' | 'update'>;
  /** How changed files are shown, here and in the side bar. */
  readonly filesView: () => FilesView;
  /** Has them shown as a list or as a tree everywhere, and remembers it. */
  readonly keepFilesView: (isList: boolean) => Promise<void>;
  readonly repositories: () => Promise<FoundWorktrees>;
  /** Writes the commit-graph of a repository, and says how it ended. */
  readonly optimize: (wt: RepoWorktree) => Promise<boolean>;
  /** What only the window can do. */
  readonly window: HostWindow;
  /** Gives the time in Unix seconds. */
  readonly nowSeconds: () => number;
}
