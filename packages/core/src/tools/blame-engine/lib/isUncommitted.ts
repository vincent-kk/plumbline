import type { Sha } from '#core/tools/git';
import { ZERO_SHA_PATTERN } from '../constants/blameFormat';

/**
 * Tells whether a blamed line's commit id stands for a line that is not committed.
 * @param commit - A full commit id as blame gives it.
 * @returns Whether the id is all zeros.
 */
export function isUncommitted(commit: Sha): boolean {
  return ZERO_SHA_PATTERN.test(commit);
}
