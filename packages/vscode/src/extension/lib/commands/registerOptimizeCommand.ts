import * as vscode from 'vscode';
import {
  GIT_ERROR,
  type GitError,
  type GitRunner,
} from '@plumbline/core/tools/git';
import {
  FILE_SCHEME,
  optimizeRepository,
  type RepoLocator,
} from '@plumbline/core/tools/repo';
import { COMMAND_TEXT, COMMANDS } from '../../constants/commands';

/** The message of a failed run: why git cannot be used, or the failure's kind. */
const failureText = (error: GitError) => {
  const { optimizeFailed, gitMissing, gitTooOld, gitInstalled } = COMMAND_TEXT;
  switch (error.kind) {
    case GIT_ERROR.gitMissing:
      return `${optimizeFailed}: ${gitMissing}`;
    case GIT_ERROR.versionUnsupported:
      return `${optimizeFailed}: ${gitTooOld} ${error.version} ${gitInstalled}`;
    default:
      return `${optimizeFailed} (${error.kind}).`;
  }
};

/**
 * Registers `plumbline.repository.optimize` (card `git-8`): it writes the commit graph
 * with Bloom filters for the repository of the active file under a progress
 * notification, and ends with one message. VS Code calls the handler by the command id.
 */
export function registerOptimizeCommand(
  runner: Pick<GitRunner, 'version' | 'run'>,
  locator: Pick<RepoLocator, 'locate'>,
): vscode.Disposable {
  return vscode.commands.registerCommand(
    COMMANDS.optimizeRepository,
    async () => {
      const git = await runner.version();
      if (!git.ok) {
        void vscode.window.showWarningMessage(failureText(git.error));
        return;
      }
      const document = vscode.window.activeTextEditor?.document;
      const located =
        document?.uri.scheme === FILE_SCHEME
          ? await locator.locate(document.uri.fsPath)
          : undefined;
      if (located === undefined || !located.ok || located.value === undefined) {
        void vscode.window.showWarningMessage(COMMAND_TEXT.optimizeNoFile);
        return;
      }
      const { worktree } = located.value;
      const written = await vscode.window.withProgress(
        {
          location: vscode.ProgressLocation.Notification,
          title: COMMAND_TEXT.optimizeProgress,
        },
        () => optimizeRepository(runner, worktree),
      );
      if (written.ok) {
        void vscode.window.showInformationMessage(COMMAND_TEXT.optimizeDone);
      } else {
        void vscode.window.showWarningMessage(failureText(written.error));
      }
    },
  );
}
