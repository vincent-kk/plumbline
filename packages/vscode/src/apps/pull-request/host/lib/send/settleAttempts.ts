import type { Writing } from '@plumbline/core/tools/github';
import type { ReadPull, SendingParts } from '../../types/sending';
import type { ReviewAttempt } from '../../types/unsent';
import { matchReview } from './matchReview';
import { withArrived } from './withArrived';

/**
 * Notes what became of the reviews whose answer was lost, by what GitHub has now.
 * @returns The last one that has arrived.
 */
export async function settleAttempts(
  { deps, learn, work }: SendingParts,
  open: ReadPull,
  attempts: readonly ReviewAttempt[],
  { head, reviews }: Writing,
): Promise<ReviewAttempt | undefined> {
  let last: ReviewAttempt | undefined;
  for (const one of attempts) {
    const { id } = one;
    // Read for each, so that the one that was just settled is known.
    const review = matchReview(one, reviews, work.waiting(open).reviews);
    if (review === undefined) {
      await work.note(open, [{ op: 'closed', id }]);
      continue;
    }
    await work.note(open, [
      { op: 'arrived', id },
      { op: 'review', id: review.id },
    ]);
    const comments = one.commit === head ? one.comments : [];
    const now = deps.nowSeconds();
    const taken = { review: { id: review.id, comments } };
    learn(open, (opened) => withArrived(opened, taken, now));
    last = one;
  }
  return last;
}
