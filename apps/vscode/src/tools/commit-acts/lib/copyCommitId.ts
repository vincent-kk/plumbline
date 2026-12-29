import * as vscode from 'vscode';
import type { Sha } from '@plumbline/core/tools/git';
import { COMMIT_ACTS, shortId } from '#vscode/tools/commit-facts';

/** Puts the whole id of a commit on the clipboard, and says so in the status bar. */
export async function copyCommitId(commit: Sha): Promise<void> {
  const { commitCopied, copiedMs } = COMMIT_ACTS;
  await vscode.env.clipboard.writeText(commit);
  const short = shortId(commit);
  vscode.window.setStatusBarMessage(`${commitCopied} ${short}`, copiedMs);
}
