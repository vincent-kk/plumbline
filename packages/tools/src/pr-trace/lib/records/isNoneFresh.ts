import { NONE_LIFETIME_SECONDS } from '../../constants/entryFormat';

/**
 * Tells whether "no pull request" is still believed. A time in the future is of a clock that
 * was set back, and would else keep the answer for longer than its lifetime.
 * @param askedAt - When the answer was asked, in Unix seconds.
 * @param now - The time in Unix seconds.
 */
export function isNoneFresh(askedAt: number, now: number): boolean {
  return askedAt <= now && now - askedAt < NONE_LIFETIME_SECONDS;
}
