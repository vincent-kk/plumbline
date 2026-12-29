import * as vscode from 'vscode';
import { changeTitle, openCommit } from '#vscode/tools/commit-acts';
import { compareVersions } from '#vscode/tools/revisions';
import type { RepoWorktree } from '@plumbline/core/tools/repo';
import { SIDE_BAR } from '../../constants/presentation';
import type { HistoryChange } from '../../types/history';
import type { SideBarDependencies } from '../../types/sideBarDependencies';

/**
 * Opens what a commit did to the file of a history, at the line of one. Where git named no path
 * the whole commit opens, since the present path may be another file there.
 */
export async function openHistoryChange(
  deps: Pick<SideBarDependencies, 'commits' | 'history'>,
  worktree: RepoWorktree,
  { commit, line, parentIsMissing, path, previous }: HistoryChange,
): Promise<void> {
  const name = path ?? previous?.path;
  if (name === undefined) {
    return openCommit(deps, { worktree, commit });
  }
  const right = path === undefined ? undefined : { commit, path };
  const versionOf = (one: typeof right) =>
    one && { commit: one.commit, path: Buffer.from(one.path) };
  await compareVersions(worktree, {
    left: versionOf(previous),
    right: versionOf(right),
    name,
    title: changeTitle(name, previous?.commit, right?.commit),
    line: line === undefined ? undefined : line - 1,
  });
  if (parentIsMissing) {
    void vscode.window.showInformationMessage(SIDE_BAR.history.missingBefore);
  }
}
