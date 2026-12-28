import { EVENTS, WRITES } from '../../constants/writing';
import type { Changes, ReviewComment } from '../../types/writing';
import type { Query } from '../client/askQuery';

/** The name of the review among the parts of a request. */
export const REVIEW_PART = 'review';

/** The name of a mark by its place. */
export const markPart = (index: number): string => `m${index}`;

const threadOf = ({ body, line, path, startLine }: ReviewComment) => ({
  ...{ path, line, side: 'RIGHT', body },
  ...(startLine !== undefined && { startLine, startSide: 'RIGHT' }),
});

/**
 * Makes one request of a review and some marks, in this order. Everything that is not a constant travels in the variables.
 * @param pullRequestId - By which GitHub knows the pull request.
 */
export function buildWrite(
  pullRequestId: string,
  { marks, review }: Changes,
): Query {
  const parts = [
    ...(review === undefined
      ? []
      : [
          {
            ...{ name: REVIEW_PART, write: WRITES.review },
            input: {
              ...{ pullRequestId, commitOID: review.commit },
              ...{ event: EVENTS[review.verdict], body: review.body },
              threads: review.comments.map(threadOf),
            },
          },
        ]),
    ...marks.map(({ isViewed, path }, index) => ({
      name: markPart(index),
      write: isViewed ? WRITES.viewed : WRITES.unviewed,
      input: { pullRequestId, path },
    })),
  ];
  const declared = parts.map(({ name, write }) => `$${name}: ${write.input}`);
  const fields = parts.map(
    ({ name, write: { answer, field } }) =>
      `${name}: ${field}(input: $${name}) { ${answer} }`,
  );
  return {
    query: `mutation (${declared.join(', ')}) { ${fields.join(' ')} }`,
    variables: Object.fromEntries(
      parts.map(({ input, name }) => [name, input]),
    ),
  };
}
