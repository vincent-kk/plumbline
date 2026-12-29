import type * as vscode from 'vscode';
import type { LinePull } from '../lib/commands/pullLinkCommands';
import type { BlameChange } from './blameChange';
import type { Blamed } from './blamed';
import type { BlameSnapshot } from './blameSnapshot';

/** The blame, with what the extension drives on it and what others ask it. */
export interface Blame extends vscode.Disposable, Blamed {
  /** Hears what changed, in the order in which it is told. */
  readonly onChange: vscode.Event<BlameChange>;
  /** Has it ask `commitsBeside` again, whose answer is another one now. */
  watchPulls(): void;
  /** The state of every open document, for tests. */
  snapshot(): BlameSnapshot;
  /** Forgets hidden documents and refreshes the visible ones, as after a settings change. */
  refreshAll(): void;
  /** Draws everything again, as after a settings change. */
  redraw(): void;
  /** Turns whole-file blame on or off in the window; on only from a link's document, or the active editor's, with a blame. */
  toggleFileBlame(args?: unknown): void;
  /** Shows the column of commits with whole-file blame, which it turns on when it is off, or takes the column away; says why not where lines wrap. */
  toggleCommits(args?: unknown): void;
  /** The same for a button that says which of the two it does; it changes nothing where that is so already. */
  showCommits(isWanted: boolean, args?: unknown): void;
  /** Opens the list of the status bar for the file that is shown. */
  showMenu(): Promise<void>;
  /** Fetches the missing objects of the active document and blames it. */
  fetchActive(): Promise<void>;
  /**
   * Opens the files of the commit a link names, of a link's line, or of the active editor's
   * cursor line.
   */
  openCommit(args?: unknown): Promise<void>;
  /** Opens the header, stat and patch of that commit as a text. */
  openCommitPatch(args?: unknown): Promise<void>;
  /** Copies the id of the commit `openCommit` would open. */
  copyCommitId(args?: unknown): Promise<void>;
  /** Opens the page of that commit in the browser. */
  openCommitOnGithub(args?: unknown): Promise<void>;
  /** Goes to that commit in the branch graph. */
  showCommitInGraph(args?: unknown): Promise<void>;
  /** Opens the file of a link's line, or of the cursor line, as the line's commit left it. */
  openFileAtCommit(args?: unknown): Promise<void>;
  /** Opens the diff of a line's previous change, or of the cursor line's. */
  openPreviousChange(args?: unknown): Promise<void>;
  /** Asks GitHub again about the commit of a link's line, or of the cursor line. */
  lookUpPullRequest(args?: unknown): void;
  /** Opens the pull request of a link's line, or of the cursor line, in the browser. */
  openPullRequest(args?: unknown): Promise<void>;
  /** Finds the pull request of a link's line, or of the cursor line; says so without one. */
  findPullRequest(args?: unknown): LinePull | undefined;
  /** Copies the address of that pull request. */
  copyPullRequestLink(args?: unknown): Promise<void>;
  /** Shows the open hover again in the view of its argument, an `AskedView`. */
  showHoverView(args?: unknown): Promise<void>;
  /** Lists the commits of a link's file, or of the active editor's file. */
  showFileHistory(args?: unknown): Promise<void>;
}
