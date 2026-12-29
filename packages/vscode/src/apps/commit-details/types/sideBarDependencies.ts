import type { CommitHistory } from '#vscode/tools/commit-facts';
import type { FilesView } from '#vscode/tools/page-kit';
import type { CommitInfoReader } from '@plumbline/core/tools/blame-engine';
import type { Uri } from 'vscode';
import type { Sha } from '@plumbline/core/tools/git';
import type { PullRequests } from '#vscode/tools/pull-words';
import type { RepoWorktree } from '@plumbline/core/tools/repo';

/** What the views of the side bar use. */
export interface SideBarDependencies {
  /** Read whenever `Changed Files` is drawn. */
  readonly filesView: () => FilesView;
  /** Read whenever a hover is shown. */
  readonly hoverSettings: () => {
    /** `plumbline.hover.showAuthorPicture`. */
    readonly showAuthorPicture: boolean;
  };
  /** Reads what the actions open and what is told of a commit. */
  readonly history: CommitHistory;
  /** Reads the names of authors without the mark of the user, for the rows of the histories. */
  readonly commits: CommitInfoReader;
  /** The present, in Unix seconds. */
  readonly nowSeconds: () => number;
  /** What is known about the pull requests of commits, looked up in the background. */
  readonly pullRequests: PullRequests;
  /**
   * Gives the pages of the repositories that the remotes of a worktree name.
   * @returns `undefined` when git could not tell.
   */
  readonly readRepositoryUrls: (
    wt: RepoWorktree,
  ) => Promise<readonly string[] | undefined>;
  /** Goes to a commit in the branch graph. */
  readonly showInGraph: (wt: RepoWorktree, commit: Sha) => void;
  /** The command that the rows of the histories run. */
  readonly openHistoryCommand: string;
  /** The id of the command that fetches the rest of a history, with the id of its view. */
  readonly fetchHistoryCommand: string;
  /** The command that the rows of `Changed Files` run. */
  readonly openFileCommand: string;
  /** Holds what the pages of the side bar load, and nothing else. */
  readonly webviewFolder: Uri;
  /** The command that lists the history of the file of the cursor. */
  readonly actionCommands: { readonly fileHistory: string };
  readonly pullCommands: {
    readonly signIn: string;
    /** Opens the reviewer for the pull request of its argument. */
    readonly reviewPull: string;
  };
}
