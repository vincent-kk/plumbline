import * as vscode from 'vscode';
import {
  copyCommitId,
  openCommit,
  openCommitPage,
} from '#vscode/tools/commit-acts';
import type { DetailsModel } from '../../types/detailsModel';
import type { PageMessage } from '../../types/pageMessage';
import type { Subject } from '../../types/subject';
import type { SideBarDependencies } from '../../types/sideBarDependencies';

/**
 * Does what the page asked for, with the commit the host shows. A page that speaks of another
 * commit, or of one the message does not name, is not heard.
 * @param shown - What was drawn last, and what it was drawn from.
 */
export async function runAct(
  deps: SideBarDependencies,
  shown: { readonly subject: Subject; readonly model: DetailsModel },
  { name, key, at = -1 }: Extract<PageMessage, { kind: 'act' }>,
): Promise<void> {
  const { subject, model } = shown;
  if (
    subject.kind !== 'commit' ||
    model.kind !== 'commit' ||
    model.key !== key
  ) {
    return;
  }
  const { worktree, commit, place } = subject;
  const named = model.named[at];
  switch (name) {
    case 'openCommit':
      return openCommit(deps, { worktree, commit, place });
    case 'copyCommitId':
      return copyCommitId(commit);
    case 'openCommitOnGithub':
      return openCommitPage(deps, worktree, commit);
    case 'showInGraph':
      return deps.showInGraph(worktree, commit);
    case 'openNamedCommit':
      return named === undefined
        ? undefined
        : openCommit(deps, { worktree, commit: named });
    case 'reviewPull': {
      const pull = model.pulls[at];
      if (pull?.canReview) {
        const { reviewPull } = deps.pullCommands;
        const asked = { worktree, url: pull.url };
        await vscode.commands.executeCommand(reviewPull, asked);
      }
      return;
    }
    case 'signIn':
      await vscode.commands.executeCommand(deps.pullCommands.signIn);
      return;
    case 'lookUp':
      return deps.pullRequests.ask(worktree, commit);
  }
}
