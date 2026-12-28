import { TIME_WORDS } from '../constants/timeWords';
import { ageOf } from './ageOf';

/**
 * Reads the time between two moments for a narrow list, such as `3d`.
 * @param nowSeconds - The present, in Unix seconds.
 * @param thenSeconds - The commit time, in Unix seconds; a later time reads as `now`.
 */
export function formatShortAge(
  nowSeconds: number,
  thenSeconds: number,
): string {
  const { short } = TIME_WORDS.relative;
  const age = ageOf(nowSeconds, thenSeconds);
  return age === undefined ? short.now : `${age.count}${short[age.unit]}`;
}
