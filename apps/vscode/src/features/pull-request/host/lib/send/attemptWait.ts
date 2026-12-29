import { ATTEMPT_WAIT } from '../../constants/sending';
import type { ReviewAttempt } from '../../types/unsent';

/**
 * Tells until when the reviews that may still arrive are waited for.
 * @param now - In Unix seconds. An attempt that is later than now was written before the clock was set back; how old it is
 *   cannot be told, so it is not waited for.
 * @returns A time in Unix seconds, or nothing when they can be looked for.
 */
export function attemptWait(
  attempts: readonly ReviewAttempt[],
  now: number,
): number | undefined {
  const ends = attempts
    .filter(({ at, lostAt = at }) => lostAt <= now)
    .map(({ at, lostAt }) =>
      lostAt === undefined
        ? at + ATTEMPT_WAIT.left
        : lostAt + ATTEMPT_WAIT.lost,
    )
    .filter((end) => end > now);
  return ends.length > 0 ? Math.max(...ends) : undefined;
}
