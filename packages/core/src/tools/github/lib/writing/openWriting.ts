import { OBJECT_ID, type Result } from '#core/tools/git';
import { REVIEWS_FIELD } from '../../constants/writing';
import type { GithubFailure } from '../../types/pulls';
import type { Writing } from '../../types/writing';
import { askQuery } from '../client/askQuery';
import type { Endpoint } from '../client/endpoint';
import { isPullNumber } from '../pulls/isPullNumber';
import { isMissingPull } from '../reviewer/isMissingPull';
import { readPastReviews } from './readPastReviews';
import { sendChanges } from './sendChanges';
import { sendPart } from './sendPart';

/**
 * Asks who would write to a pull request, and which commit is its head by now. The answer is the only way to write, with
 * the token that was answered.
 * @param author - The account whose reviews are looked for; none are without it.
 * @param restMs - The rest between two requests that write.
 * @returns The way, or nothing when the repository has no such pull request.
 * @throws TypeError (as a rejection) for a number no pull request can have.
 */
export async function openWriting(
  endpoint: Endpoint,
  number: number,
  author: string | undefined,
  restMs: number,
): Promise<Result<Writing | undefined, GithubFailure>> {
  if (!isPullNumber(number)) {
    throw new TypeError('not a pull request number');
  }
  const { owner, repo: name } = endpoint.repository;
  const [declared, field] =
    author === undefined ? ['', ''] : [', $author: String!', REVIEWS_FIELD];
  const query = `query ($owner: String!, $name: String!, $number: Int!${declared}) { viewer { login } repository(owner: $owner, name: $name) { pullRequest(number: $number) { id headRefOid ${field} } } }`;
  const variables = { owner, name, number, ...(author && { author }) };
  return askQuery<Writing | undefined>(
    endpoint,
    { query, variables },
    (answer, write) => {
      if (answer.errors !== undefined && isMissingPull(answer)) {
        return { value: undefined };
      }
      const { repository, viewer } = (answer.data ?? {}) as {
        repository?: { pullRequest?: Partial<Record<string, unknown>> | null };
        viewer?: { login?: unknown } | null;
      };
      const { headRefOid: head, id, reviews } = repository?.pullRequest ?? {};
      const past = author === undefined ? [] : readPastReviews(reviews);
      if (
        typeof viewer?.login !== 'string' ||
        typeof id !== 'string' ||
        typeof head !== 'string' ||
        !OBJECT_ID.test(head) ||
        past === undefined
      ) {
        return undefined;
      }
      const url = new URL(endpoint.addresses.graphql);
      const { answeredAt } = answer;
      return {
        value: {
          ...{ viewer: viewer.login, head, reviews: past },
          ...(answeredAt !== undefined && { answeredAt }),
          send: (changes, onArrived) =>
            sendChanges(
              changes,
              (part) => sendPart(write, url, id, part),
              restMs,
              onArrived,
            ),
        },
      };
    },
    undefined,
    isMissingPull,
  );
}
