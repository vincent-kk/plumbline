import type { Reader } from '../types/reader';

/** Reads a list of at most so many values; one wrong value refuses all of it. */
export const listOf =
  <T>(read: Reader<T>, most: number): Reader<readonly T[]> =>
  (value) => {
    if (!Array.isArray(value) || value.length > most) {
      return undefined;
    }
    const all = Array.from(value, read);
    const right = all.filter((one) => one !== undefined);
    return right.length === all.length
      ? { value: right.map((one) => one.value) }
      : undefined;
  };
