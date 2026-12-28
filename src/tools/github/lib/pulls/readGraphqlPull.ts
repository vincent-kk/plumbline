import { PULL_STATES } from '../../constants/pullStates';
import type { PullRequestRef } from '../../types/pulls';
import { isPullNumber } from './isPullNumber';
import { readFullName } from './readFullName';
import { readPullExtras } from './readPullExtras';

/** The fields `PULL_FIELDS` asks for; none is trusted to be there. */
interface GraphqlPull {
  readonly number?: unknown;
  readonly state?: unknown;
  readonly title?: unknown;
  readonly createdAt?: unknown;
  readonly closedAt?: unknown;
  readonly mergedAt?: unknown;
  readonly baseRefName?: unknown;
  readonly repository?: { readonly nameWithOwner?: unknown } | null;
}

/**
 * Reads one pull request of a GraphQL answer.
 * @param node - The entry; anything, since a server gave it.
 * @returns It, or `undefined` when a needed field is missing or of another type.
 */
export function readGraphqlPull(node: unknown): PullRequestRef | undefined {
  const pull = (node ?? {}) as GraphqlPull;
  const { number, mergedAt, baseRefName: baseRef } = pull;
  const state = PULL_STATES.get(pull.state);
  const repository = readFullName(pull.repository?.nameWithOwner);
  const merged = Date.parse(String(mergedAt)) / 1000;
  if (
    !isPullNumber(number) ||
    typeof baseRef !== 'string' ||
    state === undefined ||
    repository === undefined ||
    (state === 'merged' && !Number.isFinite(merged))
  ) {
    return undefined;
  }
  return {
    number,
    state,
    baseRef,
    repository,
    ...readPullExtras(pull.title, pull.createdAt, pull.closedAt),
    ...(state === 'merged' && { mergedAt: merged }),
  };
}
