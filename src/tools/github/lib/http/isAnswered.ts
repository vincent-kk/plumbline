import type { GithubFailure } from '../../types/pulls';

/** The reasons of a failure that a server answered with; the others are codes of the network. */
const ANSWERED = /^(?:status-\d+|graphql-error|malformed|forbidden)$/;

/**
 * Tells whether a server refused to answer or could not, so that another way of asking it may do. It is not so for a limit,
 * which holds for every way, for a request that was ended, and for a server that was not reached.
 */
export const isAnswered = (failure: GithubFailure): boolean =>
  failure.kind === 'auth-required' ||
  (failure.kind === 'failed' && ANSWERED.test(failure.reason));
