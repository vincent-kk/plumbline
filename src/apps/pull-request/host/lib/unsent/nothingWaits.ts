import { foldUnsent, NOTHING_UNSENT } from './foldUnsent';
import { isSettled } from './isSettled';
import { readOperation } from './readOperation';

/**
 * Tells whether nothing is lost with the operations of one owner: no work of the user waits, and there is no review of which
 * nobody knows whether it arrived.
 * @param kept - All of them, as they were read. One that is no operation may be a comment of the user, so it counts as one.
 */
export function nothingWaits(kept: readonly unknown[]): boolean {
  const operations = kept.flatMap((one) => readOperation(one) ?? []);
  const found = foldUnsent(NOTHING_UNSENT, operations);
  return operations.length === kept.length && isSettled(found);
}
