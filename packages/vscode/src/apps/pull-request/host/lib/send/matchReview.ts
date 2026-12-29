import type { PastReview } from '@plumbline/core/tools/github';
import { CLOCK_DIFFERENCE } from '../../constants/sending';
import type { ReviewAttempt } from '../../types/unsent';
import { plainText } from '../unsent/plainText';

const keyOf = ({
  body,
  line,
  path,
}: {
  readonly body: string;
  readonly line?: number;
  readonly path: string;
}) => JSON.stringify([path, line, plainText(body)]);

/**
 * Finds the review of an attempt among those of the account.
 * @param known - The ids of the reviews that are known to have arrived, which are others with the same words.
 */
export function matchReview(
  { at, body, comments, commit, githubAt, verdict }: ReviewAttempt,
  reviews: readonly PastReview[],
  known: ReadonlySet<string>,
): PastReview | undefined {
  const own = new Set(comments.map(keyOf));
  const since =
    githubAt === undefined
      ? at - CLOCK_DIFFERENCE.machine
      : githubAt - CLOCK_DIFFERENCE.github;
  return reviews.find(
    (one) =>
      !known.has(one.id) &&
      one.createdAt >= since &&
      // What GitHub does not tell any more cannot speak against it.
      (one.verdict ?? verdict) === verdict &&
      (one.commit ?? commit) === commit &&
      plainText(one.body) === plainText(body) &&
      one.commentCount === comments.length &&
      one.comments.every((comment) => own.has(keyOf(comment))),
  );
}
