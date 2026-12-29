import * as vscode from 'vscode';
import type { Sha } from '@plumbline/core/tools/git';
import type { PullTracer } from '@plumbline/core/tools/pr-trace';
import type { RepoWorktree } from '@plumbline/core/tools/repo';
import { COMMIT_ACTS } from '#vscode/tools/commit-facts';

/** Opens the page of a commit in the browser, or tells that no repository is known. */
export async function openCommitPage(
  { pullRequests }: { readonly pullRequests: Pick<PullTracer, 'get'> },
  worktree: RepoWorktree,
  commit: Sha,
): Promise<void> {
  const page = pullRequests.get(worktree, commit)?.repositoryUrl;
  if (page === undefined) {
    void vscode.window.showInformationMessage(COMMIT_ACTS.noRepository);
    return;
  }
  await vscode.env.openExternal(
    vscode.Uri.parse(`${page}/commit/${commit}`, true),
  );
}
