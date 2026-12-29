import type { GithubFailure } from '../../types/pulls';
import { isLimitSpent } from './isLimitSpent';
import type { ApiResponse } from '#core/tools/https-request';

/** Reads a header that holds a count of seconds, or `undefined` for anything else. */
const secondsIn = (value: unknown) =>
  typeof value === 'string' && /^\d{1,12}$/.test(value)
    ? Number(value)
    : undefined;

/**
 * Makes the failure of a response that asks to wait. The time of the reset counts only when
 * no request is left: GitHub sends that header with every response.
 */
export function limitFailure(response: ApiResponse): GithubFailure {
  const { headers } = response;
  const retryAfter = secondsIn(headers['retry-after']);
  if (retryAfter !== undefined) {
    return { kind: 'rate-limited', retryAfter };
  }
  const resetAt = isLimitSpent(response)
    ? secondsIn(headers['x-ratelimit-reset'])
    : undefined;
  return {
    kind: 'rate-limited',
    ...(resetAt === undefined ? {} : { resetAt }),
  };
}
