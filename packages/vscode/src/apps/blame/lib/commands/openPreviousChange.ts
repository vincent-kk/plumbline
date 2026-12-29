import * as vscode from 'vscode';
import { compareVersions } from '#vscode/tools/revisions';
import { COMMIT_ACTS } from '#vscode/tools/commit-facts';
import type { BlameDependencies } from '../../types/blameDependencies';
import type { CommittedTarget } from './resolveCommitted';
import { changeTitle } from '#vscode/tools/commit-acts';
import { lineOrigin } from '@plumbline/core/tools/blame-engine/history';

/**
 * Opens VS Code's diff of a line's file at the previous commit, under its previous
 * path, against the file at the line's commit, with the cursor on the line (card
 * `len-20`); a line without a previous commit diffs against an empty document.
 * At the end of a shallow clone it says that nothing before is there.
 */
export async function openPreviousChange(
  target: CommittedTarget,
  { readCutCommits }: Pick<BlameDependencies, 'readCutCommits'>,
): Promise<void> {
  const { group, record } = target;
  // The mark of `git blame` does not tell: it has it for the first commit of a whole repository too.
  const cut = await readCutCommits(record.file.worktree);
  if (cut.has(group.commit)) {
    void vscode.window.showInformationMessage(
      COMMIT_ACTS.commitFiles.parentMissing,
    );
    return;
  }
  const { path, line, previous } = lineOrigin(
    record.file.path,
    group,
    target.line + 1,
  );
  const name = Buffer.from(path).toString('utf8');
  await compareVersions(record.file.worktree, {
    left: previous,
    right: { commit: group.commit, path },
    name,
    title: changeTitle(name, previous?.commit, group.commit),
    line: line - 1,
  });
}
