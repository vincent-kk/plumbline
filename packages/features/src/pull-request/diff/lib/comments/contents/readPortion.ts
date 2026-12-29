import {
  GIT_DIFF_FORM,
  GIT_OPTION,
  GIT_SUBCOMMAND,
} from '@plumbline/tools/git';
import type {
  Comparison,
  CommitSpan,
} from '#features/pull-request/diff/types/comparison';
import type { ChangedFile } from '#features/pull-request/diff/types/pullDiff';
import type { ReadGit } from './createGitReading';
import { cutDiff, pairOf } from './cutDiff';
import { ALL_LINES, parseComparison } from './parseComparison';
import { toComparison } from './toComparison';

/**
 * Reads several files of a diff in one call.
 * @returns What it gives for certain. A file is missing when the attributes of the user keep its text away or could
 *   have forced it, and when git took other files for renamed than in the whole diff; it is to be read alone.
 */
export async function readPortion(
  read: ReadGit,
  { base, head }: CommitSpan,
  files: readonly ChangedFile[],
): Promise<ReadonlyMap<ChangedFile, Comparison>> {
  const paths = files.flatMap(({ path, oldPath }) =>
    oldPath === undefined ? [path] : [oldPath, path],
  );
  const diff = await read([
    ...[GIT_SUBCOMMAND.diff, ...GIT_DIFF_FORM, '--full-index', ALL_LINES],
    ...[base, head, GIT_OPTION.beforePaths, ...paths],
  ]);
  const cut = cutDiff(diff ?? Buffer.alloc(0));
  const found = new Map<ChangedFile, Comparison>();
  for (const file of files) {
    const text = cut.get(pairOf(file.oldId, file.newId));
    // Read by its id alone, a content with this byte is a binary one, whatever the attributes of its path say.
    const parsed =
      text === undefined || text.includes(0)
        ? undefined
        : parseComparison(text.toString());
    if (parsed !== undefined) {
      found.set(file, toComparison(file, parsed));
    }
  }
  return found;
}
