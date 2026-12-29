import type { CommitInfoReader } from '@plumbline/core/tools/blame-engine';
import type { CodeLensForm } from '../constants/codeLens';
import type { PullRequests } from '#vscode/tools/pull-words';

/** What the code lenses use. */
export interface CodeLensDependencies {
  /** The command the authors code lens runs, with a `FunctionLink`: the history of the function (card `len-27`). */
  readonly authorsCommand: string;
  /** The code lens settings, read whenever lenses are drawn. */
  readonly codeLensSettings: () => {
    readonly enabled: boolean;
    readonly form: CodeLensForm;
  };
  readonly commits: CommitInfoReader;
  /** The present, in Unix seconds. */
  readonly nowSeconds: () => number;
  /** What is known about the pull requests of commits, looked up in the background. */
  readonly pullRequests: PullRequests;
  /** The command that opens the commit of a `LineLink`. */
  readonly actionCommands: { readonly openCommit: string };
  /** The commands about the pull request of a `LineLink`. */
  readonly pullCommands: { readonly lookUp: string; readonly openPull: string };
}
