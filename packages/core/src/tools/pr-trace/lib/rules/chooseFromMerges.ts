import { LOCAL_NOTE } from '../../constants/localNotes';
import type { LocalAnswer } from '../../types/localAnswer';
import { readMergeTitle } from './readMergeTitle';
import { readTitleNumber } from './readTitleNumber';

/**
 * Chooses the innermost merge that counts for a commit off the base's chain (card `prt-2`,
 * step 3). A merge title counts only when it names the asked repository's owner; the
 * outermost merge counts always.
 * @param merges - The titles of the merges that `findMerges` gave, outermost first.
 * @param owner - The owner of the asked repository in lower case; without it, every merge
 *   counts.
 * @param refusedOwn - The number of the commit's own merge title, refused for its owner.
 * @returns The answer, or `undefined` when no title holds a number.
 */
export function chooseFromMerges(
  merges: readonly string[],
  owner: string | undefined,
  refusedOwn: number | undefined,
): LocalAnswer | undefined {
  let refused = refusedOwn;
  for (let at = merges.length - 1; at >= 0; at--) {
    const title = merges[at] ?? '';
    const merge = readMergeTitle(title);
    const number = merge?.number ?? readTitleNumber(title);
    if (number === undefined) {
      continue;
    }
    if (merge && at > 0 && owner !== undefined && merge.owner !== owner) {
      refused ??= number;
      continue;
    }
    return at === merges.length - 1
      ? { number }
      : { number, note: LOCAL_NOTE.outer };
  }
  return refused === undefined
    ? undefined
    : { number: refused, note: LOCAL_NOTE.guardRefused };
}
