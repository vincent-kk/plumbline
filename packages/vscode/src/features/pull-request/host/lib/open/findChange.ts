import type { Uri } from 'vscode';
import { COMMIT_ACTS, shortId } from '#vscode/tools/commit-facts';
import { cleanText } from '@plumbline/core/tools/safe-text';
import {
  changeSides,
  compare,
  emptyDocument,
  hasText,
} from '#vscode/tools/revisions';
import type { ChangedFile } from '@plumbline/core/features/pull-request/diff';
import type { JudgedFiles, Place } from '../../types/review';
import type { Pair } from './pairOf';

/** A file whose comparison a press opens. */
export interface FoundChange {
  readonly pair: Pair;
  readonly file: ChangedFile;
  /** Where the file is on the disk; missing for one that is not there after the change. */
  readonly uri: Uri | undefined;
  /** Opens it, and leaves the focus where the press was. */
  readonly open: () => Promise<void>;
  /** Opens the same two documents under the same title, and gives them the focus. */
  readonly reopen: () => Promise<void>;
}

/**
 * Finds one visible file of a comparison. Both sides can only be read.
 * @returns The file and its two documents, of which nothing is opened yet; nothing for a file that has no text to open.
 */
export function findChange(
  { worktree }: Pick<Place, 'worktree'>,
  { comparison, visible }: JudgedFiles,
  name: string,
): FoundChange | undefined {
  const file = visible.find((one) => one.path === name && hasText(one));
  if (file === undefined) {
    return undefined;
  }
  const { base, head } = comparison;
  const sides = changeSides(worktree, comparison, file);
  const { diffSeparator } = COMMIT_ACTS;
  const names = [...(base === undefined ? [] : [shortId(base)]), shortId(head)];
  const left = sides.left ?? emptyDocument(worktree, name);
  const right = sides.right ?? emptyDocument(worktree, name);
  const title = `${cleanText(name)} (${names.join(diffSeparator)})`;
  return {
    pair: { left: String(left), right: String(right) },
    file,
    uri: sides.right && sides.file,
    open: () => compare(left, right, title, { keepsFocus: true }),
    reopen: () => compare(left, right, title),
  };
}
