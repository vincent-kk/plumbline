/** The largest number the cache entry of an answer can hold. */
const MAX_NUMBER = 0xffff_ffff;

/** Tells whether a field of an answer is the number of a pull request. */
export function isPullNumber(value: unknown): value is number {
  return (
    Number.isInteger(value) && Number(value) >= 1 && Number(value) <= MAX_NUMBER
  );
}
