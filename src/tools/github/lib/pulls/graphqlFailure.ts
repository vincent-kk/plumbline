import type { GithubFailure } from '../../types/pulls';
import { errorTypes } from './errorTypes';

/** The error types of a reached limit; GitHub documents no value, and both are in use. */
const LIMIT_TYPES: readonly unknown[] = ['RATE_LIMITED', 'RATE_LIMIT'];

/** The error types by which GitHub says that the token may not see something. */
const NO_PERMISSION: readonly unknown[] = [
  'NOT_FOUND',
  'FORBIDDEN',
  'INSUFFICIENT_SCOPES',
];

/**
 * Tells what the errors beside a GraphQL answer mean. GitHub answers 200 also when it could
 * not answer, so an answer with errors is a failure.
 * @param errors - The field `errors` of the body.
 * @returns The failure, or `undefined` when there is no error.
 */
export function graphqlFailure(errors: unknown): GithubFailure | undefined {
  const types = errorTypes(errors);
  if (types.some((type) => LIMIT_TYPES.includes(type))) {
    return { kind: 'rate-limited' };
  }
  if (types.some((type) => NO_PERMISSION.includes(type))) {
    return { kind: 'auth-required' };
  }
  return types.length > 0
    ? { kind: 'failed', reason: 'graphql-error' }
    : undefined;
}
