import type { Reader } from '../types/reader';

/** Reads a text of at most so many characters. */
export const text =
  (most: number): Reader<string> =>
  (value) =>
    typeof value === 'string' && value.length <= most ? { value } : undefined;
