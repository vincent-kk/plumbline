import * as vscode from 'vscode';
import { COMMIT_ACTS, type CommitSources } from '#vscode/tools/commit-facts';
import type { RepoLocator } from '@plumbline/core/tools/repo';
import { openOtherPage, type PageWay } from '#vscode/tools/revisions';
import { cutCommitUri, readCutCommit } from './files/cutCommitUri';
import { readComparison } from './files/readComparison';
import { openCommitPatch } from './openCommitPatch';

/**
 * Opens the files before or after those of a tab that has only some of its commit, in its place.
 * @param deps.locator - Finds the worktree again: the window may have been opened anew since.
 * @param asked - The address of the tab, which VS Code gives with a press of a button there. Nothing is done for another one.
 * @param beforeOpening - Is waited for right before the files are opened, and hears of how many.
 * @returns Whether something was opened: the files, or the patch when git cannot read the commit.
 */
export async function openOtherFiles(
  deps: CommitSources & { readonly locator: Pick<RepoLocator, 'locate'> },
  way: PageWay,
  asked: unknown,
  beforeOpening?: (files: number) => Promise<void>,
): Promise<boolean> {
  const cut = readCutCommit(asked);
  if (cut === undefined) {
    return false;
  }
  const { commit, page, root } = cut;
  const inside = vscode.Uri.joinPath(vscode.Uri.file(root), 'any').fsPath;
  const located = await deps.locator.locate(inside);
  const worktree = located.ok ? located.value?.worktree : undefined;
  if (worktree === undefined) {
    const { repositoryMissing } = COMMIT_ACTS.commitFiles;
    void vscode.window.showInformationMessage(repositoryMissing);
    return false;
  }
  const comparison = await readComparison(deps, worktree, commit);
  if (comparison !== undefined) {
    const { changed, span, title } = comparison;
    const end = await openOtherPage(
      {
        ...{ title, worktree, span, files: changed.files, page },
        nameOf: (other) => cutCommitUri({ root, commit, page: other }),
      },
      ...([way, beforeOpening] as const),
    );
    if (end === 'nothing') {
      void vscode.window.showInformationMessage(
        COMMIT_ACTS.commitFiles.nothingThere,
      );
    }
    return end === 'opened';
  }
  await openCommitPatch(worktree.gitDir, commit);
  return true;
}
