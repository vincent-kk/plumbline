import type { ApiHost } from '../../types/auth';
import type { GithubFailure, PullRequestRef } from '../../types/pulls';
import { readPicture } from '../pictures/readPicture';
import { withoutPictureErrors } from '../pictures/withoutPictureErrors';
import { graphqlFailure } from './graphqlFailure';
import { readBranchName } from './readBranchName';
import { readGraphqlPull } from './readGraphqlPull';
import { refusedCommits } from './refusedCommits';

/** The parts of a GraphQL answer this module reads; none is trusted to be there. */
interface GraphqlBody {
  readonly data?: {
    readonly repository?: Readonly<Record<string, unknown>> | null;
  } | null;
  readonly errors?: unknown;
}

/** What one page said about one commit. */
export interface CommitPage {
  readonly known: boolean;
  readonly pulls: readonly PullRequestRef[];
  readonly authorPicture?: string;
  readonly isPictureRefused?: true;
  /** The cursor of the next page, when there is one. */
  readonly next?: string;
}

/** Reads the field of one commit; `null` is a commit the repository does not have. */
function readCommit(field: unknown, host: ApiHost): CommitPage | undefined {
  if (field === null) {
    return { known: false, pulls: [] };
  }
  const { associatedPullRequests: found, author } = (field ?? {}) as {
    author?: { avatarUrl?: unknown } | null;
    associatedPullRequests?: {
      nodes?: unknown;
      pageInfo?: { hasNextPage?: unknown; endCursor?: unknown };
    } | null;
  };
  if (!Array.isArray(found?.nodes)) {
    return undefined;
  }
  const pulls = found.nodes.map(readGraphqlPull);
  const authorPicture = readPicture(author?.avatarUrl, host);
  const { hasNextPage, endCursor } = found.pageInfo ?? {};
  if (
    typeof hasNextPage !== 'boolean' ||
    (hasNextPage && typeof endCursor !== 'string')
  ) {
    return undefined;
  }
  return pulls.every((pull) => pull !== undefined)
    ? {
        known: true,
        pulls,
        ...(authorPicture && { authorPicture }),
        ...(hasNextPage && typeof endCursor === 'string'
          ? { next: endCursor }
          : {}),
      }
    : undefined;
}

/**
 * Reads the answer to a query of `buildPullsQuery`. GitHub answers 200 also when it could
 * not answer, so an answer with errors is a failure, never "no pull request".
 * @param body - The parsed JSON.
 * @param count - How many commits were asked.
 * @param host - The host that was asked, whose pictures count.
 * @returns One page per commit, in the order asked, and the default branch; or the failure.
 */
export function readGraphqlPulls(
  body: unknown,
  count: number,
  host: ApiHost,
):
  | { readonly pages: readonly CommitPage[]; readonly defaultBranch?: string }
  | GithubFailure {
  const { data, errors: all } = (body ?? {}) as GraphqlBody;
  const { errors, refusedPictures } = withoutPictureErrors(all);
  const failure = graphqlFailure(errors);
  if (failure?.kind === 'auth-required') {
    const refused = refusedCommits(errors);
    // A smaller batch can tell the commits the token may not see from the others.
    return refused !== undefined && (count === 1 || refused.size < count)
      ? { kind: 'failed', reason: 'forbidden' }
      : failure;
  }
  const repository = data?.repository;
  if (
    failure !== undefined ||
    repository === undefined ||
    repository === null
  ) {
    return failure ?? { kind: 'failed', reason: 'graphql-error' };
  }
  const pages = Array.from({ length: count }, (_, index) => {
    const field = `c${index}`;
    const page = readCommit(repository[field], host);
    return page && refusedPictures.has(field)
      ? { ...page, isPictureRefused: true as const }
      : page;
  });
  if (!pages.every((page) => page !== undefined)) {
    return { kind: 'failed', reason: 'malformed' };
  }
  const branch = (repository.defaultBranchRef ?? {}) as { name?: unknown };
  const defaultBranch = readBranchName(branch.name);
  return { pages, ...(defaultBranch !== undefined && { defaultBranch }) };
}
