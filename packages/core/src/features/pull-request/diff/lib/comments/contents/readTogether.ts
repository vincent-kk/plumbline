import type {
  Comparison,
  CommitSpan,
} from '#core/features/pull-request/diff/types/comparison';
import type { ChangedFile } from '#core/features/pull-request/diff/types/pullDiff';
import type { ReadGit } from './createGitReading';
import { cutPortions, type PortionLimits, type SizedFile } from './cutPortions';
import { obstacleOf } from './obstacleOf';
import { readPortion } from './readPortion';
import { readSizes } from './readSizes';

/**
 * Reads the two sides of many files with few calls of git, one after the other.
 * @param files - Files that have both sides.
 * @returns What it can give for certain. A file that is in no portion is to be read alone, which also tells why it cannot
 *   be read. A portion is read only when it is asked for, so that one is in memory at a time.
 */
export async function* readTogether(
  read: ReadGit,
  span: CommitSpan,
  files: readonly ChangedFile[],
  limits: PortionLimits,
): AsyncGenerator<ReadonlyMap<ChangedFile, Comparison>> {
  const ids = files.flatMap(({ oldId, newId }) => [oldId, newId]);
  const sizes = (await readSizes(read, ids)) ?? [];
  const sized = files.flatMap((file, at): readonly SizedFile[] => {
    const [base = NaN, head = NaN] = sizes.slice(2 * at, 2 * at + 2);
    return obstacleOf([base, head]) === undefined
      ? [{ file, bytes: base + head }]
      : [];
  });
  for (const portion of cutPortions(sized, limits)) {
    yield await readPortion(read, span, portion);
  }
}
