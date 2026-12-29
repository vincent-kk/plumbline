// The answers of a fake GitHub to the questions of the reviewer.
import type {
  FakeAnswer,
  SeenRequest,
} from '@plumbline/core/src/tools/github/__tests__/helpers/fakeGithub';

/** A pull request into `main`, open unless a commit merged it. */
export interface ReviewedPull {
  readonly number: number;
  readonly base: string;
  readonly head: string;
  readonly files: number;
  readonly additions: number;
  readonly deletions: number;
  readonly merge?: string;
  readonly title?: string;
  readonly author?: string;
  /** In Unix seconds. */
  readonly updatedAt?: number;
  /** In the words of GitHub; none when nobody reviewed it. */
  readonly decision?: string;
  /** The state of all its checks together; none when it has none. */
  readonly checks?: string;
  /** The files that the user has read; the others are not named. */
  readonly viewed?: readonly string[];
}

const UPDATED_AT = Date.UTC(2026, 1, 1) / 1000;
const viewer = { login: 'me' };

const pageOf = (nodes: readonly object[]) => ({
  pageInfo: { hasNextPage: false, endCursor: null },
  nodes,
});
const summaryOf = ({
  author = 'ann',
  number,
  title = `Work ${number}`,
  updatedAt = UPDATED_AT,
}: ReviewedPull) => ({
  ...{ number, title, author: { login: author } },
  updatedAt: new Date(updatedAt * 1000).toISOString(),
});
const marksOf = ({ checks, decision }: ReviewedPull) => ({
  reviewDecision: decision ?? null,
  commits: {
    nodes: checks ? [{ commit: { statusCheckRollup: { state: checks } } }] : [],
  },
});
const openedOf = (pull: ReviewedPull) => ({
  ...{ ...summaryOf(pull), ...marksOf(pull), id: `PR_${pull.number}` },
  state: pull.merge === undefined ? 'OPEN' : 'MERGED',
  ...{ baseRefName: 'main', baseRefOid: pull.base, headRefOid: pull.head },
  mergeCommit: pull.merge === undefined ? null : { oid: pull.merge },
  ...{ changedFiles: pull.files, additions: pull.additions },
  ...{ deletions: pull.deletions, bodyHTML: '<p>What it does.</p>' },
  ...{ viewerDidAuthor: false, headRefName: 'work', all: { totalCount: 1 } },
  ...{ isCrossRepository: false, headRef: { id: 'REF_1' } },
  files: pageOf(
    (pull.viewed ?? []).map((path) => ({ path, viewerViewedState: 'VIEWED' })),
  ),
  reviewThreads: pageOf([]),
});

/** Answers one request, or gives `undefined` for one that is not the reviewer's. */
export function reviewAnswers(
  { path, body }: SeenRequest,
  pulls: readonly ReviewedPull[],
): FakeAnswer | undefined {
  if (!path.endsWith('/graphql')) {
    return undefined;
  }
  const { query, variables } = JSON.parse(body) as {
    query: string;
    variables: Readonly<Record<string, unknown>>;
  };
  if (query.startsWith('mutation')) {
    // It takes all that is written.
    const taken = Object.keys(variables).map((name) => [
      name,
      name === 'review'
        ? { pullRequestReview: { id: 'PRR_1' } }
        : { clientMutationId: null },
    ]);
    return { body: { data: Object.fromEntries(taken) } };
  }
  const named = (number: unknown) =>
    pulls.find((pull) => pull.number === number);
  if (query.includes('all: pullRequests') || query.includes(': search(')) {
    const { length } = pulls;
    const list = pageOf(pulls.map(summaryOf));
    const searched = { issueCount: length, ...list };
    const repository = { all: { totalCount: length, ...list } };
    const data = { viewer, repository, requested: searched, mine: searched };
    return { body: { data } };
  }
  if (query.includes('p0: pullRequest')) {
    const marks = Object.entries(variables).flatMap(([name, number]) => {
      const pull = named(number);
      return pull ? [[name.replace('n', 'p'), marksOf(pull)] as const] : [];
    });
    return { body: { data: { repository: Object.fromEntries(marks) } } };
  }
  const pull = named(variables.number);
  return pull === undefined
    ? undefined
    : {
        body: { data: { viewer, repository: { pullRequest: openedOf(pull) } } },
      };
}
