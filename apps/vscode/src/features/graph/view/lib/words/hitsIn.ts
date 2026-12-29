/**
 * Finds every place of a pattern in a text.
 * @param pattern - Has the flag `g`.
 * @returns The beginning and the end of each, without those that hold no letter.
 */
export const hitsIn = (
  text: string,
  pattern: RegExp,
): readonly (readonly [number, number])[] =>
  [...text.matchAll(pattern)]
    .map(({ 0: { length }, index }) => [index, index + length] as const)
    .filter(([from, to]) => from < to);
