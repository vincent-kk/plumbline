import type { Reader } from '../types/reader';

/** Reads a yes or a no. */
export const flag: Reader<boolean> = (value) =>
  typeof value === 'boolean' ? { value } : undefined;
