import { changeTitle } from '#vscode/tools/commit-acts';
import { lineOrigin } from '@plumbline/core/tools/blame-engine/history';
import { compareVersions } from '#vscode/tools/revisions';
import type { CommittedTarget } from './resolveCommitted';

/**
 * Opens VS Code's diff of a file as `HEAD` has it, under its path there, against its document, with the cursor on the line.
 * @param target - A line that is not committed, in a file that `HEAD` has.
 */
export async function openUncommittedChange({
  document,
  group,
  line,
  record,
}: CommittedTarget): Promise<void> {
  const { path, worktree } = record.file;
  const { previous } = lineOrigin(path, group, line + 1);
  const name = Buffer.from(path).toString('utf8');
  await compareVersions(worktree, {
    left: previous,
    right: document.uri,
    ...{ name, line },
    title: changeTitle(name, previous?.commit, group.commit),
  });
}
