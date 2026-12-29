/** Says a number with its word, which is the first one for one and the second one for any other number. */
export const countOf = (
  count: number,
  [one, several]: readonly [string, string],
): string => `${count} ${count === 1 ? one : several}`;
