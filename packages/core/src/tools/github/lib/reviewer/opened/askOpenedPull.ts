import type { Result } from '#core/tools/git';
import {
  ABOUT_FIELDS,
  PART_FIELDS,
} from '#core/tools/github/constants/openedPull';
import type { OpenedPull, PullPart } from '#core/tools/github/types/openedPull';
import type { GithubFailure } from '#core/tools/github/types/pulls';
import { askQuery } from '../../client/askQuery';
import type { Endpoint } from '../../client/endpoint';
import { isPullNumber } from '../../pulls/isPullNumber';
import { areChecksRefused } from '../areChecksRefused';
import { isMissingPull } from '../isMissingPull';
import { missingParts } from './missingParts';
import { readOpenedPull } from './readOpenedPull';
import { withoutBranchErrors } from './withoutBranchErrors';

const PARTS: readonly PullPart[] = ['viewed', 'threads', 'checks'];

/**
 * Asks for all that a review begins with, in one question. A server that does not know a part of it refuses the whole, so
 * it is asked once more without that part.
 * @param unknown - The parts that this server does not know. What is learned of it is added, for the next question.
 * @returns It, or nothing when the repository has no such pull request.
 * @throws TypeError (as a rejection) for a number no pull request can have.
 */
export async function askOpenedPull(
  endpoint: Endpoint,
  number: number,
  unknown: Set<PullPart>,
  signal: AbortSignal | undefined,
): Promise<Result<OpenedPull | undefined, GithubFailure>> {
  if (!isPullNumber(number)) {
    throw new TypeError('not a pull request number');
  }
  const { owner, repo } = endpoint.repository;
  const ask = () => {
    const missing = PARTS.filter((part) => unknown.has(part));
    const asked = PARTS.filter((part) => !unknown.has(part));
    const fields = [ABOUT_FIELDS, ...asked.map((part) => PART_FIELDS[part])];
    const query = `query ($owner: String!, $name: String!, $number: Int!) { viewer { login } repository(owner: $owner, name: $name) { pullRequest(number: $number) { ${fields.join(' ')} } } }`;
    return askQuery<{
      readonly pull?: OpenedPull;
      readonly without?: readonly PullPart[];
    }>(
      endpoint,
      { query, variables: { owner, name: repo, number } },
      (given) => {
        const answer = withoutBranchErrors(given);
        const without = missingParts(answer);
        if (without !== undefined) {
          return { value: { without } };
        }
        if (answer.errors !== undefined && isMissingPull(answer)) {
          return { value: {} };
        }
        const pull = readOpenedPull(answer, number, new Set(asked), missing);
        return pull && { value: { pull } };
      },
      signal,
      (given) => {
        const answer = withoutBranchErrors(given);
        return (
          answer.errors === undefined ||
          isMissingPull(answer) ||
          areChecksRefused(answer) ||
          missingParts(answer) !== undefined
        );
      },
    );
  };
  const first = await ask();
  if (!first.ok) {
    return first;
  }
  if (first.value.without === undefined) {
    return { ok: true, value: first.value.pull };
  }
  first.value.without.forEach((part) => unknown.add(part));
  const second = await ask();
  if (!second.ok) {
    return second;
  }
  return second.value.without === undefined
    ? { ok: true, value: second.value.pull }
    : { ok: false, error: { kind: 'failed', reason: 'graphql-error' } };
}
