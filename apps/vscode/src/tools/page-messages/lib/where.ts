import type { Reader } from '../types/reader';

/** Reads only what also passes a test of all its fields together. */
export const where =
  <T>(read: Reader<T>, isRight: (value: T) => boolean): Reader<T> =>
  (value) => {
    const found = read(value);
    return found !== undefined && isRight(found.value) ? found : undefined;
  };
