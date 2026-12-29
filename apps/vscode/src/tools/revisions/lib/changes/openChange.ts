import type { Sha } from '@plumbline/core/tools/git';
import type { RepoWorktree } from '@plumbline/core/tools/repo';
import { emptyDocument } from '../documents/emptyDocument';
import { changeSides, type Span } from './changeSides';
import { compare } from './compare';
import { hasText } from './hasText';
import type { ChangedFile } from '../../types/changedFile';

/**
 * Opens what changed in one file, unless it has no text to compare.
 * @param titleOf - Names the editor by the commits of both sides; one is missing where the file is not
 *   there.
 */
export async function openChange(
  wt: RepoWorktree,
  span: Span,
  file: ChangedFile,
  titleOf: (left: Sha | undefined, right: Sha | undefined) => string,
): Promise<void> {
  if (!hasText(file)) {
    return;
  }
  const { left, right } = changeSides(wt, span, file);
  await compare(
    left ?? emptyDocument(wt, file.path),
    right ?? emptyDocument(wt, file.path),
    titleOf(left && span.base, right && span.head),
  );
}
