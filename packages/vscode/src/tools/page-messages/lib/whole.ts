import type { Reader } from '../types/reader';

/** Reads a whole number between two others, both among them. */
export const whole =
  (least = 0, most = Number.MAX_SAFE_INTEGER): Reader<number> =>
  (value) =>
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= least &&
    value <= most
      ? { value }
      : undefined;
