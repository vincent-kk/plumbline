import { TIME_WORDS } from '../constants/timeWords';

/**
 * Formats a commit time as the hover's absolute date, such as `Dec 19, 2026`.
 * @param seconds - Unix seconds. Whoever writes a commit may choose any number.
 * @param timeZone - An IANA zone; the machine's local zone when omitted.
 * @returns An empty text for a time that is no date.
 */
export function formatAbsoluteDate(seconds: number, timeZone?: string): string {
  const date = new Date(seconds * 1000);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  return new Intl.DateTimeFormat(TIME_WORDS.dateLocale, {
    ...TIME_WORDS.dateFormat,
    timeZone,
  }).format(date);
}
