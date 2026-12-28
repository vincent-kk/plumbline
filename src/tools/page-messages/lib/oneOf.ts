import type { Reader } from '../types/reader';

/** Reads one of some words. */
export const oneOf =
  <const T extends string>(...words: readonly T[]): Reader<T> =>
  (value) => {
    const found = words.find((word) => word === value);
    return found === undefined ? undefined : { value: found };
  };
