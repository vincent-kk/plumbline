import { TIME_WORDS } from '../constants/timeWords';

/** By zone. One takes far longer to make than to use, and a list writes hundreds of moments while it is scrolled. */
const formats = new Map<string | undefined, Intl.DateTimeFormat>();

/**
 * Formats a moment as its day and its time of day, such as `Dec 19, 2026, 3:05 PM`.
 * @param seconds - Unix seconds. Whoever writes a commit may choose any number.
 * @param timeZone - An IANA zone; the machine's local zone when omitted.
 * @returns An empty text for a time that is no date.
 */
export function formatMoment(seconds: number, timeZone?: string): string {
  const { clockFormat, dateFormat, dateLocale } = TIME_WORDS;
  const format =
    formats.get(timeZone) ??
    new Intl.DateTimeFormat(dateLocale, {
      ...{ ...dateFormat, ...clockFormat },
      timeZone,
    });
  formats.set(timeZone, format);
  const then = new Date(seconds * 1000);
  return Number.isNaN(then.getTime()) ? '' : format.format(then);
}
