import type { GithubFailure } from '../../types/pulls';
import { isLimitSpent } from './isLimitSpent';
import { limitFailure } from './limitFailure';
import type { ApiResponse } from '#core/tools/https-request';

/**
 * Judges the errors of an answer whose status is good: beside a limit that is spent they are about the limit, whatever
 * they say.
 * @returns The failure as it was given, or the one that tells how long to wait.
 */
export const asLimit = (
  failure: GithubFailure,
  response: ApiResponse,
): GithubFailure =>
  failure.kind === 'rate-limited' || isLimitSpent(response)
    ? limitFailure(response)
    : failure;
