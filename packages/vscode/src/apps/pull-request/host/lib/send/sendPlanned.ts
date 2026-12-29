import type {
  Arrived,
  SendFailure,
  Writing,
} from '@plumbline/core/tools/github';
import type { ReadPull, SendingParts } from '../../types/sending';
import type { UnsentOperation } from '../../types/unsent';
import { afterMarks } from './afterMarks';
import type { SendPlan } from './planSend';
import { withArrived } from './withArrived';

/** What became of a plan. */
export interface PlanEnd {
  readonly isReviewed: boolean;
  /** How many files were marked. */
  readonly marks: number;
  /** Why not all arrived; `not-noted` when it did and this could not be written down. */
  readonly failure?: SendFailure | { readonly kind: 'not-noted' };
}

/**
 * Sends a plan and notes what arrives. The attempt of its review stays open as long as nobody knows what became of it.
 * @param attempt - Its id; missing without a review.
 */
export async function sendPlanned(
  { deps, learn, work }: SendingParts,
  open: ReadPull,
  { head, send }: Writing,
  { marks, review }: SendPlan,
  attempt: string | undefined,
): Promise<PlanEnd> {
  let count = 0;
  let isReviewed = false;
  const onArrived = async (arrived: Arrived) => {
    const isReview = arrived.review !== undefined;
    count += arrived.marks.length;
    isReviewed ||= isReview;
    // Another window can have changed a tick meanwhile. Without the disk, what this one knows has to do.
    await work.reread(open).catch(() => undefined);
    const waiting = work.waiting(open);
    // The lines of another commit are others than those of the head, for which the conversations are shown.
    const comments = review?.commit === head ? review.comments : [];
    const now = deps.nowSeconds();
    const taken = {
      marks: arrived.marks,
      ...(isReview && { review: { id: arrived.review, comments } }),
    };
    learn(open, (opened) => withArrived(opened, taken, now));
    const paths = new Set(arrived.marks.map(({ path }) => path));
    const marked = marks.filter(({ path }) => paths.has(path));
    await work.note(open, [
      ...(isReview && attempt !== undefined
        ? [
            { op: 'arrived', id: attempt } as const,
            { op: 'review', id: arrived.review } as const,
          ]
        : []),
      ...afterMarks(marked, waiting),
    ]);
  };
  let failure: SendFailure | undefined;
  try {
    failure = await send(
      {
        marks: marks.map(({ isViewed, path }) => ({ path, isViewed })),
        ...(review && { review }),
      },
      onArrived,
    );
  } catch {
    const kind = 'not-noted';
    return { isReviewed, marks: count, failure: { kind } };
  }
  if (attempt !== undefined && !isReviewed) {
    const isLost = failure?.kind === 'unknown' && failure.isReview;
    const what: UnsentOperation = isLost
      ? { op: 'lost', id: attempt, at: deps.nowSeconds() }
      : { op: 'closed', id: attempt };
    // When this cannot be written the attempt stays open, and the review is looked for all the same.
    await work.note(open, [what]).catch(() => undefined);
  }
  return { isReviewed, marks: count, ...(failure && { failure }) };
}
