import type { ApiResponse } from '#core/tools/https-request';

/**
 * Tells whether the token has no request left until its limit is renewed. GitHub says so
 * beside a refusal, beside the errors of a 200, and beside the last good answer.
 */
export function isLimitSpent({ headers }: ApiResponse): boolean {
  return headers['x-ratelimit-remaining'] === '0';
}
