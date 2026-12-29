import { changeTitle } from '#vscode/tools/commit-acts';
import { openChange } from '#vscode/tools/revisions';
import type { FilesModel } from '../../types/filesModel';

/**
 * Opens what the commit changed in one file.
 * @param model - What the list shows; a file it does not hold is not opened.
 * @param asked - What the row names: a commit and a path.
 */
export async function openChangedFile(
  model: FilesModel,
  asked: unknown,
): Promise<void> {
  if (
    model.kind !== 'files' ||
    typeof asked !== 'object' ||
    asked === null ||
    !('commit' in asked && 'path' in asked) ||
    asked.commit !== model.subject.commit
  ) {
    return;
  }
  const { listed, subject } = model;
  const { parent } = listed;
  const { commit, worktree } = subject;
  const file = listed.files.find(({ path }) => path === asked.path);
  if (file === undefined) {
    return;
  }
  const span = { head: commit, ...(parent !== undefined && { base: parent }) };
  await openChange(worktree, span, file, (left, right) =>
    changeTitle(file.path, left, right),
  );
}
