import * as vscode from 'vscode';
import type { PullRequests } from '@tools/pull-words';
import type { Sha } from '@tools/git';
import type { RepoWorktree } from '@tools/repo';

/**
 * Opens the page of a commit's pull request in the browser. The state of an open one is asked for again, as after
 * a press in a hover.
 * @returns Whether one is known.
 */
export async function openPull(
  pullRequests: Pick<PullRequests, 'get' | 'reopened'>,
  worktree: RepoWorktree,
  commit: Sha,
): Promise<boolean> {
  const { url } = pullRequests.get(worktree, commit) ?? {};
  if (url === undefined) {
    return false;
  }
  await vscode.env.openExternal(vscode.Uri.parse(url, true));
  pullRequests.reopened(worktree, commit);
  return true;
}
