import { TIME_WORDS } from '../constants/timeWords';

/**
 * Formats a moment of today as its time of day, such as `3:05 PM`.
 * @param seconds - Unix seconds.
 * @param timeZone - An IANA zone; the machine's local zone when omitted.
 */
export function formatClock(seconds: number, timeZone?: string): string {
  return new Intl.DateTimeFormat(TIME_WORDS.dateLocale, {
    ...TIME_WORDS.clockFormat,
    timeZone,
  }).format(new Date(seconds * 1000));
}
