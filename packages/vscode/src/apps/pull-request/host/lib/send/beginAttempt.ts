import type { ReadPull, SendingParts } from '../../types/sending';
import type { ReviewAttempt, Unsent } from '../../types/unsent';
import { isSameWords } from '../unsent/words';
import type { SendPlan } from './planSend';

type Review = NonNullable<SendPlan['review']>;

/** What became of an attempt before anything was sent. */
export type Begun =
  | { readonly kind: 'begun'; readonly id: string }
  /** Another window's came first. */
  | { readonly kind: 'waits'; readonly first: ReviewAttempt }
  /** Something of the review does not wait any more: another window has sent, deleted or changed it. */
  | { readonly kind: 'changed' };

/** Whether all of a review still waits as it is. */
const isWaiting = ({ comments, draft }: Unsent, review: Review) => {
  const waiting = new Set(comments.map(({ id }) => id));
  return (
    isSameWords(draft, review) &&
    review.comments.every(({ id }) => waiting.has(id))
  );
};

/**
 * Notes that a review is about to leave, and looks once more at what waits: whatever another window did before this note is
 * seen now, and whatever it begins afterwards sees the note.
 * @param githubAt - The present by the clock of GitHub, when it is known.
 */
export async function beginAttempt(
  { deps, work }: SendingParts,
  open: ReadPull,
  review: Review,
  githubAt: number | undefined,
): Promise<Begun> {
  const id = crypto.randomUUID();
  const made: ReviewAttempt = {
    ...{ id, at: deps.nowSeconds(), ...review },
    ...(githubAt !== undefined && { githubAt }),
  };
  await work.note(open, [{ op: 'attempt', ...made }]);
  const now = await work.reread(open);
  const [first = made] = now.attempts;
  if (first.id === id && isWaiting(now, review)) {
    return { kind: 'begun', id };
  }
  await work.note(open, [{ op: 'closed', id }]);
  return first.id === id ? { kind: 'changed' } : { kind: 'waits', first };
}
