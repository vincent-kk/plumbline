import type { Reader } from '../types/reader';

/** Reads a number between two others, both among them, that need not be whole. */
export const number =
  (least: number, most: number): Reader<number> =>
  (value) =>
    typeof value === 'number' && value >= least && value <= most
      ? { value }
      : undefined;
