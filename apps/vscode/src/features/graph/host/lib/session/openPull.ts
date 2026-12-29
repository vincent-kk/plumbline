import * as vscode from 'vscode';
import type { PullRequests } from '#vscode/tools/pull-words';
import type { Sha } from '@plumbline/core/tools/git';
import type { RepoWorktree } from '@plumbline/core/tools/repo';

/**
 * Opens the page of a commit's pull request in the browser. The state of an open one is asked for again, as after
 * a press in a hover.
 */
export async function openPull(
  pullRequests: Pick<PullRequests, 'reopened'>,
  worktree: RepoWorktree,
  commit: Sha,
  url: string,
): Promise<void> {
  await vscode.env.openExternal(vscode.Uri.parse(url, true));
  pullRequests.reopened(worktree, commit);
}
