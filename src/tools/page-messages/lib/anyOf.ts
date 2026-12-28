import type { Reader } from '../types/reader';

/** Reads what one of some readers takes, as one of several shapes. */
export const anyOf =
  <T>(...readers: readonly Reader<T>[]): Reader<T> =>
  (value) => {
    for (const read of readers) {
      const found = read(value);
      if (found !== undefined) {
        return found;
      }
    }
    return undefined;
  };
