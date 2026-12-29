import type { Result } from '#core/tools/git';
import { LIST_PAGE } from '#core/tools/github/constants/api';
import type {
  PullList,
  PullListKind,
} from '#core/tools/github/types/openedPull';
import type { GithubFailure } from '#core/tools/github/types/pulls';
import { askQuery } from '../../client/askQuery';
import type { Endpoint } from '../../client/endpoint';
import { readPullPage } from '../readPullPage';

type Whose = PullListKind['whose'];

/** The fields of a list, and no more: reviews and checks made it three times as slow. */
const PAGE =
  'pageInfo { hasNextPage endCursor } nodes { ... on PullRequest { number title updatedAt author { login } } }';
const ALL: readonly Whose[] = ['requested', 'mine', 'all'];
/** The states as the field `pullRequests` names them, and as a search does. */
const STATES: Readonly<
  Record<
    PullListKind['state'],
    { readonly field: string; readonly search: string }
  >
> = {
  open: { field: 'OPEN', search: 'is:open' },
  merged: { field: 'MERGED', search: 'is:merged' },
  closed: { field: 'CLOSED', search: 'is:closed is:unmerged' },
};
const SEARCHES = {
  requested: 'review-requested:@me',
  mine: 'author:@me',
} as const;

const isCount = (value: unknown): value is number =>
  Number.isSafeInteger(value) && Number(value) >= 0;

/**
 * Asks for one page of a list of pull requests, the latest change first. The first page comes with the numbers of the other
 * lists, in the same question.
 * @param after - The `next` of the page before.
 */
export async function askPulls(
  endpoint: Endpoint,
  { state, whose }: PullListKind,
  after: string | undefined,
  signal: AbortSignal | undefined,
): Promise<Result<PullList, GithubFailure>> {
  const { owner, repo } = endpoint.repository;
  const wanted = after === undefined ? ALL : [whose];
  /** Every list is asked for with a length, also where only its number counts. */
  const sizeOf = (one: Whose) =>
    one !== whose
      ? 'first: 1'
      : `first: ${LIST_PAGE}${after === undefined ? '' : ', after: $after'}`;
  const pageOf = (one: Whose) => (one === whose ? ` ${PAGE}` : '');
  const inRepository = wanted.includes('all')
    ? `repository(owner: $owner, name: $name) { all: pullRequests(states: ${STATES[state].field}, ${sizeOf('all')}, orderBy: { field: UPDATED_AT, direction: DESC }) { totalCount${pageOf('all')} } }`
    : '';
  const searched = (['requested', 'mine'] as const).filter((one) =>
    wanted.includes(one),
  );
  const searches = searched.map(
    (one) =>
      `${one}: search(query: $${one}, type: ISSUE, ${sizeOf(one)}) { issueCount${pageOf(one)} }`,
  );
  const variables = {
    ...(wanted.includes('all') && { owner, name: repo }),
    ...Object.fromEntries(
      searched.map((one) => [
        one,
        `repo:${owner}/${repo} is:pr ${STATES[state].search} ${SEARCHES[one]} sort:updated-desc`,
      ]),
    ),
    ...(after !== undefined && { after }),
  };
  const declared = Object.keys(variables).map((name) => `$${name}: String!`);
  const query = `query (${declared.join(', ')}) { viewer { login } ${[inRepository, ...searches].filter(Boolean).join(' ')} }`;
  return askQuery<PullList>(
    endpoint,
    { query, variables },
    ({ data }) => {
      const { mine, repository, requested, viewer } = (data ?? {}) as {
        mine?: { issueCount?: unknown } | null;
        requested?: { issueCount?: unknown } | null;
        repository?: { all?: { totalCount?: unknown } | null } | null;
        viewer?: { login?: unknown } | null;
      };
      const all = repository?.all;
      const page = readPullPage({ all, mine, requested }[whose]);
      const counts = {
        ...{ requested: requested?.issueCount, mine: mine?.issueCount },
        all: all?.totalCount,
      };
      if (page === undefined || typeof viewer?.login !== 'string') {
        return undefined;
      }
      const found = { ...page, viewer: viewer.login };
      if (after !== undefined) {
        return { value: found };
      }
      return isCount(counts.requested) &&
        isCount(counts.mine) &&
        isCount(counts.all)
        ? {
            value: {
              ...found,
              counts: {
                ...{ requested: counts.requested, mine: counts.mine },
                all: counts.all,
              },
            },
          }
        : undefined;
    },
    signal,
  );
}
