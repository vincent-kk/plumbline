import type { Result } from '#core/tools/git';
import { PULL_FIELDS } from '../../constants/pullFields';
import type { GithubFailure, NumberedPulls } from '../../types/pulls';
import type { RequestStop } from '../../types/requestStop';
import { graphqlFailure } from '../pulls/graphqlFailure';
import { isPullNumber } from '../pulls/isPullNumber';
import { numberField, readNumberedPulls } from '../pulls/readNumberedPulls';
import { askQuery, type QueryAnswer } from './askQuery';
import type { Endpoint } from './endpoint';

/** The path of an error about one number, or about a part of its pull request. */
const ONE_NUMBER = /^repository,p\d/;

/**
 * Tells whether an answer counts in spite of its errors: each is about one number and none is
 * a limit, and either the token is only refused some of them or something was answered.
 */
function areAboutNumbers({ data, errors }: QueryAnswer): boolean {
  const { repository } = (data ?? {}) as { repository?: object | null };
  const isAnswered = Object.values(repository ?? {}).some(Boolean);
  return (
    Array.isArray(errors) &&
    errors.every((error: { path?: unknown } | null) => {
      const kind = graphqlFailure([error])?.kind;
      return (
        ONE_NUMBER.test(String(error?.path)) &&
        (kind === 'auth-required' || (kind === 'failed' && isAnswered))
      );
    })
  );
}

/**
 * Asks which numbers of a repository are pull requests, in one GraphQL request.
 * @throws TypeError (as a rejection) for a number no pull request can have, since numbers are
 *   part of the query's text.
 */
export async function askNumbers(
  endpoint: Endpoint,
  numbers: readonly number[],
  stop: RequestStop | undefined,
): Promise<Result<NumberedPulls, GithubFailure>> {
  if (!numbers.every(isPullNumber)) {
    throw new TypeError('not a pull request number');
  }
  const { owner, repo } = endpoint.repository;
  const fields = numbers.map(
    (number, index) =>
      `${numberField(index)}: issueOrPullRequest(number: ${number}) { __typename ... on PullRequest { ${PULL_FIELDS} } }`,
  );
  const query = `query ($owner: String!, $name: String!) { repository(owner: $owner, name: $name) { ${fields.join(' ')} } }`;
  return askQuery(
    endpoint,
    { query, variables: { owner, name: repo } },
    ({ data, errors }) => {
      const { repository } = (data ?? {}) as {
        repository?: Readonly<Record<string, unknown>> | null;
      };
      return repository
        ? { value: readNumberedPulls(repository, numbers, errors) }
        : undefined;
    },
    stop,
    areAboutNumbers,
  );
}
