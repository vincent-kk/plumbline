import { OBJECT_ID, type Sha } from '#core/tools/git';
import { PULLS_PER_PAGE } from '../../constants/api';
import { PULL_FIELDS } from '../../constants/pullFields';
import type { GithubRepository } from '../../types/remote';

/** One commit of a query, with the cursor after which its pull requests are wanted. */
export interface AskedCommit {
  readonly commit: Sha;
  readonly after?: string;
}

/**
 * Builds the GraphQL request for the pull requests of several commits (card `prt-6`) and the
 * pictures of their authors. The
 * answer for the commit at place `n` comes back as the field `c<n>`. Names and cursors
 * travel as variables, so none of them can change the query.
 * @param repository - The repository asked.
 * @param commits - Full commit ids, each with its cursor.
 * @returns The JSON body.
 * @throws TypeError when an id is not a full object id, since ids are part of the text.
 */
export function buildPullsQuery(
  repository: GithubRepository,
  commits: readonly AskedCommit[],
): string {
  const variables: Record<string, string> = {
    owner: repository.owner,
    name: repository.repo,
  };
  const fields = commits.map(({ commit, after }, index) => {
    if (!OBJECT_ID.test(commit)) {
      throw new TypeError('not a commit id');
    }
    const field = `c${index}`;
    let page = `first: ${PULLS_PER_PAGE.graphql}`;
    if (after !== undefined) {
      variables[field] = after;
      page += `, after: $${field}`;
    }
    return `${field}: object(oid: "${commit}") { ... on Commit { author { avatarUrl } associatedPullRequests(${page}) { pageInfo { hasNextPage endCursor } nodes { ${PULL_FIELDS} } } } }`;
  });
  const declared = Object.keys(variables)
    .map((name) => `$${name}: String!`)
    .join(', ');
  return JSON.stringify({
    query: `query (${declared}) { repository(owner: $owner, name: $name) { defaultBranchRef { name } ${fields.join(' ')} } }`,
    variables,
  });
}
