import { OBJECT_ID } from '#core/tools/git';
import { REVIEW_STATES, UNSENT_STATE } from '../../constants/writing';
import type { PastReview } from '../../types/writing';

type Fields = Partial<Record<string, unknown>>;

function readReview(review: Fields): PastReview | undefined {
  const { body, id, state } = review;
  const { oid } = (review.commit ?? {}) as Fields;
  const { nodes, totalCount } = (review.comments ?? {}) as Fields;
  const createdAt = Date.parse(String(review.createdAt)) / 1000;
  const verdict = REVIEW_STATES.get(state);
  if (
    typeof id !== 'string' ||
    typeof body !== 'string' ||
    !REVIEW_STATES.has(state) ||
    !Number.isFinite(createdAt) ||
    typeof totalCount !== 'number' ||
    !Array.isArray(nodes)
  ) {
    return undefined;
  }
  return {
    ...{ id, body, createdAt, commentCount: totalCount },
    ...(typeof oid === 'string' && OBJECT_ID.test(oid) && { commit: oid }),
    ...(verdict && { verdict }),
    comments: nodes.map((node: Fields | null) => ({
      ...{ path: String(node?.path), body: String(node?.body) },
      ...(typeof node?.originalLine === 'number' && {
        line: node.originalLine,
      }),
    })),
  };
}

/**
 * Reads the reviews of the account that asked, without one that it has not sent yet.
 * @param reviews - The field of the answer.
 * @returns Nothing when one of them cannot be read: to overlook it could have it sent once more.
 */
export function readPastReviews(
  reviews: unknown,
): readonly PastReview[] | undefined {
  const { nodes } = (reviews ?? {}) as Fields;
  if (!Array.isArray(nodes)) {
    return undefined;
  }
  const own = nodes
    .map((node: Fields | null) => node ?? {})
    .filter(
      ({ state, viewerDidAuthor }) =>
        viewerDidAuthor !== false && state !== UNSENT_STATE,
    );
  const read = own.flatMap((one) => readReview(one) ?? []);
  return read.length === own.length ? read : undefined;
}
