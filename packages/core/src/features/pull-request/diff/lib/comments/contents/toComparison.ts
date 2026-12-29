import type { Comparison } from '#core/features/pull-request/diff/types/comparison';
import type { ChangedFile } from '#core/features/pull-request/diff/types/pullDiff';
import type { ParsedComparison } from './parseComparison';

/** Names the two texts of a file by its paths, whose endings tell the language. */
export const toComparison = (
  { path, oldPath = path }: Pick<ChangedFile, 'path' | 'oldPath'>,
  { base, changes, head }: ParsedComparison,
): Comparison => ({
  base: { name: oldPath, text: base },
  head: { name: path, text: head },
  changes,
});
