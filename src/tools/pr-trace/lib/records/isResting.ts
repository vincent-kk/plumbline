import { RETRY_AFTER_SECONDS } from '../../constants/traces';

/**
 * Tells whether the wait after a failure still runs. An end that is further away than any
 * wait is of a clock that was set back since, and counts as over.
 * @param until - When the wait ends, in Unix seconds; 0 for none.
 * @param now - The time in Unix seconds.
 */
export function isResting(until: number, now: number): boolean {
  return until > now && until <= now + RETRY_AFTER_SECONDS;
}
