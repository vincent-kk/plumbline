import { isUncommitted } from '@plumbline/core/tools/blame-engine';
import type { Sha } from '@plumbline/core/tools/git';
import { cleanText } from '@plumbline/core/tools/safe-text';
import { COMMIT_ACTS, COMMIT_TEXT, shortId } from '#vscode/tools/commit-facts';

/**
 * Names the comparison of a file between two commits, or between one and the file as it is now.
 * @param left - The commit of the older side; missing where the file is not there, as `right` is.
 * @param right - The commit of the newer side; the id of a line that is not committed for the file of now.
 */
export function changeTitle(
  path: string,
  left: Sha | undefined,
  right: Sha | undefined,
): string {
  const { diffSeparator, emptySide } = COMMIT_ACTS;
  const nameOf = (commit: Sha) =>
    isUncommitted(commit) ? COMMIT_TEXT.notCommitted : shortId(commit);
  const names = [left, right].map((commit) =>
    commit === undefined ? emptySide : nameOf(commit),
  );
  return `${cleanText(path)} (${names.join(diffSeparator)})`;
}
