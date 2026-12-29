import type { GithubFailure } from '../../types/pulls';
import { isLimitSpent } from './isLimitSpent';
import { limitFailure } from './limitFailure';
import type { ApiResponse } from '#core/tools/https-request';

/** Whether a refusal asks to wait: GitHub also answers 403 at a limit. */
const isRateLimit = (response: ApiResponse) =>
  response.status === 429 ||
  (response.status === 403 &&
    (isLimitSpent(response) ||
      response.headers['retry-after'] !== undefined ||
      /rate limit/i.test(response.body)));

/**
 * Tells what a response other than a success means.
 * @returns `undefined` for a 2xx status; `rate-limited` for a limit; `auth-required` for
 *   401, 403, and 404, by which GitHub hides a repository the token may not see; `failed`
 *   with the status for the rest, a redirect that was not followed included.
 */
export function classifyResponse(
  response: ApiResponse,
): GithubFailure | undefined {
  const { status } = response;
  if (status >= 200 && status < 300) {
    return undefined;
  }
  if (isRateLimit(response)) {
    return limitFailure(response);
  }
  return status === 401 || status === 403 || status === 404
    ? { kind: 'auth-required' }
    : { kind: 'failed', reason: `status-${status}` };
}
