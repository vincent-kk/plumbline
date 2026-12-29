import * as vscode from 'vscode';
import { copyCommitId, openCommit } from '#vscode/tools/commit-acts';
import type { HistoryActs } from '../../types/historyActs';
import type { CommitSubject } from '../../types/subject';
import type { SideBarDependencies } from '../../types/sideBarDependencies';
import type { FoundChange, HistoryView } from './createHistoryView';
import { openHistoryChange } from './openHistoryChange';

/**
 * Creates what the rows of the histories do. A row that is in no list any more does nothing.
 * @param onOpen - Called with a commit that is opened, for the views that tell of one.
 */
export function createHistoryActs(
  deps: SideBarDependencies,
  views: readonly HistoryView[],
  onOpen: (subject: CommitSubject) => void,
): HistoryActs {
  const onRow =
    (act: (found: FoundChange) => Promise<void>) => async (asked: unknown) => {
      const found = views
        .map((view) => view.find(asked))
        .find((one) => one !== undefined);
      if (found !== undefined) {
        await act(found);
      }
    };
  const subjectOf = ({ change, worktree }: FoundChange): CommitSubject => {
    const { commit, line, path } = change;
    const place = path === undefined ? undefined : { path, line };
    return { kind: 'commit', worktree, commit, place };
  };
  return {
    fetchRest: async (asked) => views.forEach((view) => view.fetchRest(asked)),
    openChange: onRow(async (found) => {
      onOpen(subjectOf(found));
      await openHistoryChange(deps, found.worktree, found.change);
    }),
    openCommit: onRow(async (found) => {
      const subject = subjectOf(found);
      onOpen(subject);
      await openCommit(deps, subject);
    }),
    copyCommitId: onRow(async ({ change }) => copyCommitId(change.commit)),
    showInGraph: onRow(async ({ change, worktree }) =>
      deps.showInGraph(worktree, change.commit),
    ),
    openPull: onRow(async ({ change, pullUrl, worktree }) => {
      if (pullUrl !== undefined) {
        await vscode.env.openExternal(vscode.Uri.parse(pullUrl, true));
        deps.pullRequests.reopened(worktree, change.commit);
      }
    }),
  };
}
