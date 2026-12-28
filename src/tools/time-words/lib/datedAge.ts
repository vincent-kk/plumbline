import { formatAbsoluteDate } from './formatAbsoluteDate';
import { formatRelativeTime } from './formatRelativeTime';

/** When something was, short and in full. */
export interface DatedAge {
  /** Such as `3 days ago`. */
  readonly age: string;
  /** Such as `3 days ago (Dec 19, 2026)`; the age alone for a time that is no date. */
  readonly dated: string;
}

/**
 * Writes when a commit was made.
 * @param thenSeconds - Its time, in Unix seconds.
 * @param timeZone - The zone of the date; local when omitted.
 */
export function datedAge(
  nowSeconds: number,
  thenSeconds: number,
  timeZone?: string,
): DatedAge {
  const age = formatRelativeTime(nowSeconds, thenSeconds);
  const date = formatAbsoluteDate(thenSeconds, timeZone);
  return { age, dated: date === '' ? age : `${age} (${date})` };
}
