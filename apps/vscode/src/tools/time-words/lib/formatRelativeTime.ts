import { TIME_WORDS } from '../constants/timeWords';
import { ageOf } from './ageOf';

/**
 * Reads the time between two moments as the line end shows it, such as `3 days ago`.
 * @param nowSeconds - The present, in Unix seconds.
 * @param thenSeconds - The commit time, in Unix seconds; a later time reads as `just now`.
 */
export function formatRelativeTime(
  nowSeconds: number,
  thenSeconds: number,
): string {
  const { ago, justNow, units, yesterday } = TIME_WORDS.relative;
  const age = ageOf(nowSeconds, thenSeconds);
  if (age === undefined) {
    return justNow;
  }
  const { count, unit } = age;
  const [one, many] = units[unit];
  return unit === 'day' && count === 1
    ? yesterday
    : `${count} ${count === 1 ? one : many} ${ago}`;
}
