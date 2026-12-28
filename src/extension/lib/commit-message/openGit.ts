import * as vscode from 'vscode';
import type { GitApi, GitExtension } from '../../types/gitExtension';

const EXTENSION_ID = 'vscode.git';

/** Gives the interface of VS Code's own Git extension, which has the message box; nothing while it is turned off. */
export async function openGit(): Promise<GitApi | undefined> {
  const extension = vscode.extensions.getExtension<GitExtension>(EXTENSION_ID);
  const git = await extension?.activate();
  return git?.enabled ? git.getAPI(1) : undefined;
}
