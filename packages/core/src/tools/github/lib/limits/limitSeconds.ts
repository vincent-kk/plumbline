import { LIMIT_WAIT_MAX_SECONDS } from '../../constants/api';
import type { GithubFailure } from '../../types/pulls';

/**
 * Tells how long a limit lasts, within what is believed of the server's word: a wrong value must not end the
 * feature.
 * @param now - The present in Unix seconds.
 * @returns The seconds from now, none or less for a time that has passed; `undefined` when nothing was said.
 */
export function limitSeconds(
  {
    resetAt,
    retryAfter,
  }: Omit<Extract<GithubFailure, { kind: 'rate-limited' }>, 'kind'>,
  now: number,
): number | undefined {
  const said =
    retryAfter ?? (resetAt === undefined ? undefined : resetAt - now);
  return said === undefined
    ? undefined
    : Math.min(said, LIMIT_WAIT_MAX_SECONDS);
}
