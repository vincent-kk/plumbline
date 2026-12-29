import type { PullPart } from '../types/openedPull';
import { REVIEW_FIELDS } from './reviewWords';

/** The files and the conversations of one page: the most that GitHub gives at once. */
export const PIECES_PAGE = 100;
/** The first comments of a conversation; the others are read on the page. */
const COMMENTS = 20;
const NEXT = 'pageInfo { hasNextPage endCursor }';
/** The same for a page from the end, where the next one is the one before it. */
const NEXT_FROM_END =
  'pageInfo { hasNextPage: hasPreviousPage endCursor: startCursor }';
const FILE_NODES = 'nodes { path viewerViewedState }';

/** The files of a pull request with what the user has read. */
export const filesField = (after = ''): string =>
  `files(first: ${PIECES_PAGE}${after}) { ${NEXT} ${FILE_NODES} }`;

/** The last files, or the last ones before a cursor. */
export const filesFromEndField = (before = ''): string =>
  `files(last: ${PIECES_PAGE}${before}) { ${NEXT_FROM_END} ${FILE_NODES} }`;

/** Its conversations about lines. */
export const threadsField = (after = ''): string =>
  `reviewThreads(first: ${PIECES_PAGE}${after}) { ${NEXT} nodes { isResolved isOutdated path line startLine diffSide comments(first: ${COMMENTS}) { totalCount nodes { author { login } body createdAt pullRequestReview { id } } } } }`;

/** The facts of a diff, which `readPullFacts` reads. */
export const FACTS_FIELDS =
  'number title state baseRefName baseRefOid headRefOid mergeCommit { oid } changedFiles additions deletions';

/** What every server tells of a pull request. */
export const ABOUT_FIELDS = `${FACTS_FIELDS} id bodyHTML author { login } viewerDidAuthor headRefName isCrossRepository headRef { id } updatedAt ${REVIEW_FIELDS.decision} all: commits(first: 1) { totalCount }`;

/** What an older one may not know. */
export const PART_FIELDS: Readonly<Record<PullPart, string>> = {
  viewed: filesField(),
  threads: threadsField(),
  checks: REVIEW_FIELDS.checks,
};

/** To which part a field belongs that a server does not know. */
export const PART_OF_FIELD: ReadonlyMap<unknown, PullPart> = new Map([
  ...(['files', 'viewerViewedState'] as const).map(
    (name) => [name, 'viewed'] as const,
  ),
  ...(
    [
      'reviewThreads',
      'isResolved',
      'isOutdated',
      'line',
      'startLine',
      'diffSide',
      'pullRequestReview',
    ] as const
  ).map((name) => [name, 'threads'] as const),
  ['statusCheckRollup', 'checks'] as const,
]);
