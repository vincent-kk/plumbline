import type { ReviewVerdict } from '../types/writing';

/** The most marks of files in one request; a value chosen without measurement. */
export const MARKS_PER_REQUEST = 50;

/** The rest between two requests that write, which GitHub asks for. */
export const WRITE_REST_MS = 1000;

/** How much of what GitHub says of refusals is shown. */
export const REFUSAL_WORDS = { characters: 300, refusals: 3 } as const;

/** GitHub's words for what a review is to say. */
export const EVENTS: Readonly<Record<ReviewVerdict, string>> = {
  comment: 'COMMENT',
  approve: 'APPROVE',
  'request-changes': 'REQUEST_CHANGES',
};

/** GitHub's words for what a review says; nothing for one that was dismissed. */
export const REVIEW_STATES: ReadonlyMap<unknown, ReviewVerdict | undefined> =
  new Map([
    ['COMMENTED', 'comment'],
    ['APPROVED', 'approve'],
    ['CHANGES_REQUESTED', 'request-changes'],
    ['DISMISSED', undefined],
  ]);

/** The state of a review that its author has not sent yet. */
export const UNSENT_STATE = 'PENDING';

/** The three things that are written. With the names of their parts these are all the texts of such a request. */
export const WRITES = {
  review: {
    input: 'AddPullRequestReviewInput!',
    field: 'addPullRequestReview',
    answer: 'pullRequestReview { id }',
  },
  viewed: {
    input: 'MarkFileAsViewedInput!',
    field: 'markFileAsViewed',
    answer: 'clientMutationId',
  },
  unviewed: {
    input: 'UnmarkFileAsViewedInput!',
    field: 'unmarkFileAsViewed',
    answer: 'clientMutationId',
  },
} as const;

/** The last reviews of an account, the most that GitHub gives at once. */
export const REVIEWS_FIELD =
  'reviews(last: 100, author: $author) { nodes { id viewerDidAuthor state body createdAt commit { oid } comments(first: 100) { totalCount nodes { path originalLine body } } } }';
