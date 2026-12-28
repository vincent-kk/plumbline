import { TIME_WORDS } from '../constants/timeWords';

const MINUTE = 60;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

type Unit = keyof typeof TIME_WORDS.relative.units;

/** The units from the largest down, with their lengths in seconds. */
const UNITS: readonly (readonly [Unit, number])[] = [
  ['year', 365 * DAY],
  ['month', 30 * DAY],
  ['day', DAY],
  ['hour', HOUR],
  ['minute', MINUTE],
];

/**
 * Counts the time between two moments in the largest unit that it fills.
 * @param nowSeconds - The present, in Unix seconds.
 * @param thenSeconds - The commit time, in Unix seconds.
 * @returns Nothing for less than a minute, and for a later time.
 */
export function ageOf(
  nowSeconds: number,
  thenSeconds: number,
): { readonly count: number; readonly unit: Unit } | undefined {
  const age = nowSeconds - thenSeconds;
  const [unit, size] = UNITS.find(([, length]) => age >= length) ?? [];
  return unit === undefined || size === undefined
    ? undefined
    : { count: Math.floor(age / size), unit };
}
