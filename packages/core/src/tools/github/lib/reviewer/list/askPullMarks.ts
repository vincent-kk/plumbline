import type { Result } from '#core/tools/git';
import { REVIEW_FIELDS } from '#core/tools/github/constants/reviewWords';
import type { PullReview } from '#core/tools/github/types/pullRequests';
import type { GithubFailure } from '#core/tools/github/types/pulls';
import { askQuery, type QueryAnswer } from '../../client/askQuery';
import type { Endpoint } from '../../client/endpoint';
import { graphqlFailure } from '../../pulls/graphqlFailure';
import { isPullNumber } from '../../pulls/isPullNumber';
import { readPullReview } from '../readPullReview';

/** Where the answer has one pull request, or something in it. */
const AT = /^repository,p\d+(,|$)/;

const pathsOf = ({ errors }: QueryAnswer): readonly string[] =>
  Array.isArray(errors)
    ? errors.map((error: { path?: unknown } | null) => String(error?.path))
    : [];

/**
 * Asks what reviewers and checks say of the pull requests of a list, in one question. One that the token may not see, or
 * that is gone, does not keep the others from being told.
 * @param parts - What to ask for.
 * @returns What is said, by number.
 */
export async function askPullMarks(
  endpoint: Endpoint,
  numbers: readonly number[],
  signal: AbortSignal | undefined,
  parts: readonly (keyof PullReview)[] = ['decision', 'checks'],
): Promise<Result<ReadonlyMap<number, PullReview>, GithubFailure>> {
  const asked = [...new Set(numbers)].filter(isPullNumber);
  if (asked.length === 0) {
    return { ok: true, value: new Map() };
  }
  const { owner, repo } = endpoint.repository;
  const fields = parts.map((part) => REVIEW_FIELDS[part]).join(' ');
  const declared = asked.map((_, at) => `, $n${at}: Int!`).join('');
  const pulls = asked.map(
    (_, at) => `p${at}: pullRequest(number: $n${at}) { ${fields} }`,
  );
  const query = `query ($owner: String!, $name: String!${declared}) { repository(owner: $owner, name: $name) { ${pulls.join(' ')} } }`;
  const variables = {
    ...{ owner, name: repo },
    ...Object.fromEntries(asked.map((number, at) => [`n${at}`, number])),
  };
  return askQuery(
    endpoint,
    { query, variables },
    (answer) => {
      const { repository } = (answer.data ?? {}) as {
        repository?: Partial<Record<string, object | null>> | null;
      };
      if (!repository) {
        return undefined;
      }
      const refused = pathsOf(answer);
      const marks = asked.flatMap((number, at) => {
        const pull = repository[`p${at}`];
        const isRefused = refused.some((path) =>
          path.startsWith(`p${at},commits`, 'repository,'.length),
        );
        return pull ? [[number, readPullReview(pull, isRefused)] as const] : [];
      });
      return { value: new Map(marks) };
    },
    signal,
    (answer) =>
      graphqlFailure(answer.errors)?.kind === 'auth-required' &&
      pathsOf(answer).every((path) => AT.test(path)),
  );
}
