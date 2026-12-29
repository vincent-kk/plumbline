import type { CommitHistory, CommitReader } from '#vscode/tools/commit-facts';
import type { LineSpan } from './lineSpan';
import type {
  BlameEngine,
  CommitInfoReader,
} from '@plumbline/core/tools/blame-engine';
import type { FileBlameStyle } from '../constants/fileBlame';
import type { ActionCommands } from './actionCommands';
import type { PullCommands } from './pullCommands';
import type { PullRequests } from '#vscode/tools/pull-words';
import type { GitError, Result, Sha } from '@plumbline/core/tools/git';
import type {
  RepoChange,
  RepoLocator,
  RepoWorktree,
  WorktreeWatch,
} from '@plumbline/core/tools/repo';

/** A feature that has a place of its own in the window, as the list of the status bar offers it. */
export interface StatusScreen {
  /** The name of a codicon. */
  readonly icon: string;
  readonly label: string;
  readonly detail: string;
  /** The id of the command that goes there. */
  readonly command: string;
}

/** What the blame uses; the extension wires each one, so this module starts no git itself. */
export interface BlameDependencies {
  /** The command ids the hover's action links run (card `len-20`). */
  readonly actionCommands: ActionCommands;
  /** The command of the item of the status bar, which opens its list (card `len-26`). */
  readonly menuCommand: string;
  /** What the list of the status bar offers before its own entry, which no file is needed for. */
  readonly screens: readonly StatusScreen[];
  /** `plumbline.fileBlame.style`, read whenever whole-file blame is drawn. */
  readonly fileBlameStyle: () => FileBlameStyle;
  /** `plumbline.fileBlame.titleWidth`: how many letters of a title the column of commits has room for. Read whenever it is drawn. */
  readonly fileBlameTitleWidth: () => number;
  /** Remembers how it was shown last, which `fileBlameStyle` says from then on. */
  readonly keepFileBlameStyle: (style: FileBlameStyle) => void;
  /**
   * Turns word wrap off for a language in the settings of the user, and tells the user when that failed.
   * @returns Whether it was written; the settings of a workspace can say otherwise all the same.
   */
  readonly turnWrapOff: (languageId: string) => Promise<boolean>;
  /** Read whenever a hover is shown. */
  readonly hoverSettings: () => {
    /** `plumbline.hover.showAuthorPicture`. */
    readonly showAuthorPicture: boolean;
  };
  /**
   * The height of a line in parts of the letters' size while `editor.lineHeight` is 0, which
   * VS Code decides by the system.
   */
  readonly usualLineRatio: number;
  /** Reads what the actions open and what is told of a commit. */
  readonly history: CommitHistory;
  /** Confirms a usable git; called when a file document is first shown. */
  readonly checkGit: () => Promise<Result<string, GitError>>;
  readonly locator: RepoLocator;
  readonly readHead: (
    wt: RepoWorktree,
    signal?: AbortSignal,
  ) => Promise<Result<Sha | undefined, GitError>>;
  /** Reads at which commits a shallow clone is cut off; none for a whole repository. */
  readonly readCutCommits: (wt: RepoWorktree) => Promise<ReadonlySet<Sha>>;
  /** Watches a worktree's git folders. */
  readonly watch: (
    wt: RepoWorktree,
    on: (change: RepoChange) => void,
  ) => WorktreeWatch;
  /** Forgets the worktree's keys after a `shallow` or `info/grafts` change. */
  readonly resetKeys: (wt: RepoWorktree) => void;
  /** Names the span the worktree's masks last; another value means they ended (card `km-4`). */
  readonly maskEra: (wt: RepoWorktree) => number;
  /** Reads what is another text once a file was written, and nothing when it is not there. */
  readonly readFileMark: (file: string) => Promise<string | undefined>;
  /** Reads when a file was last written, in Unix seconds; nothing when it is not there. */
  readonly readWriteTime: (file: string) => Promise<number | undefined>;
  /** Tells of a file that git finds no history for whether it is still to be committed, and not ignored. */
  readonly isToBeCommitted: (
    wt: RepoWorktree,
    path: Uint8Array,
    signal?: AbortSignal,
  ) => Promise<boolean>;
  readonly engine: BlameEngine;
  readonly commits: CommitInfoReader;
  /** Gives commits of the user that were read before, by which their picture is found; it reads nothing. */
  readonly ownCommits: (wt: RepoWorktree) => readonly Sha[];
  /** Gives the name of the user, marked as such, for what is not committed yet. It is read once and never fails. */
  readonly userName: (wt: RepoWorktree) => Promise<string>;
  /** The present, in Unix seconds. */
  readonly nowSeconds: () => number;
  /** How long a document with a cached answer stays visible before its recheck starts. */
  readonly recheckDelayMs: number;
  /** Writes one line to the log; it must hold no path, argument or git message (card `sh-12`). */
  readonly log: (line: string) => void;
  /** What is known about the pull requests of commits, looked up in the background. */
  readonly pullRequests: PullRequests;
  /** Goes to a commit in the branch graph. */
  readonly showInGraph: (wt: RepoWorktree, commit: Sha) => void;
  /** The commands about pull requests that the hover, the side bar and the code lenses run. */
  readonly pullCommands: PullCommands;
  /** What is read of a commit, which others share; whoever made them also forgets and ends them. */
  readonly commitReads: CommitReader;
  /**
   * Gives the commits that something else shows on these lines of a document. They are looked up in one request with that of
   * the cursor.
   */
  readonly commitsBeside: (
    uri: string,
    lines: readonly LineSpan[],
  ) => readonly Sha[];
}
