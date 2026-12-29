import * as vscode from 'vscode';
import type { CommitFiles } from '@plumbline/core/tools/blame-engine/history';
import {
  type ChangePlace,
  isWhole,
  openChanges,
  pageAround,
  pageTitle,
} from '#vscode/tools/revisions';
import type { Sha } from '@plumbline/core/tools/git';
import type { RepoWorktree } from '@plumbline/core/tools/repo';
import { COMMIT_ACTS, type CommitSources } from '#vscode/tools/commit-facts';
import { TIME_WORDS } from '#vscode/tools/time-words';
import { cutCommitUri } from './files/cutCommitUri';
import { readComparison } from './files/readComparison';
import { openCommitPatch } from './openCommitPatch';

/**
 * Says what is missing from what was opened.
 * @param opened - How many files were.
 */
function notesOn(
  { total, parentIsMissing }: CommitFiles,
  opened: number,
): string[] {
  const { cut, parentMissing } = COMMIT_ACTS.commitFiles;
  const [changed, files, open] = cut;
  const [all, some] = [total, opened].map((count) =>
    count.toLocaleString(TIME_WORDS.dateLocale),
  );
  return [
    ...(parentIsMissing ? [parentMissing] : []),
    ...(opened < total ? [`${changed} ${all} ${files} ${some} ${open}`] : []),
  ];
}

/**
 * Opens the files a commit changed side by side, against its first parent (card `len-20`): all of them, or those around
 * `place` when they are too many. The title says which, a message of how many, and the tab has a button for those before and one for
 * those after.
 * Where there is nothing to compare, or nothing can be read, the patch opens instead.
 * @param asked.worktree - One that knows the commit.
 * @param asked.place - Where in the commit it was asked for, which is in sight then.
 * @param asked.beforeOpening - Is waited for right before the files are opened, and hears of how many.
 */
export async function openCommit(
  sources: CommitSources,
  {
    worktree,
    commit,
    place,
    beforeOpening,
  }: {
    readonly worktree: RepoWorktree;
    readonly commit: Sha;
    readonly place?: ChangePlace | undefined;
    readonly beforeOpening?: ((files: number) => Promise<void>) | undefined;
  },
): Promise<void> {
  const comparison = await readComparison(sources, worktree, commit);
  if (comparison === undefined) {
    return openCommitPatch(worktree.gitDir, commit);
  }
  const { changed, span, title } = comparison;
  const page = pageAround(changed.files, place?.path);
  const name = isWhole(page)
    ? undefined
    : cutCommitUri({ root: worktree.root, commit, page });
  await beforeOpening?.(page.files.length);
  const isOpened = await openChanges(
    ...([pageTitle(title, page), worktree, span, page.files] as const),
    ...([place, name] as const),
  );
  if (!isOpened) {
    return openCommitPatch(worktree.gitDir, commit);
  }
  const notes = notesOn(changed, page.files.length);
  if (notes.length > 0) {
    void vscode.window.showInformationMessage(notes.join(' '));
  }
}
