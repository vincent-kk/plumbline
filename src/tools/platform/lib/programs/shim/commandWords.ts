/** Stands for the arguments that the `.cmd` was given. */
const ARGUMENTS = '%*';
const WORD = /"[^"]*"|[^\s"]+/g;

/**
 * Gives the words of the command that a `.cmd` ends in, without their quotes: the program, and what comes before the
 * arguments that it was given. The last such line counts.
 * @returns Nothing at all when no line passes the arguments on.
 */
export function commandWords(text: string): readonly string[] {
  const line = text
    .split(/\r?\n/)
    .findLast((one) => one.trimEnd().endsWith(ARGUMENTS));
  const words: readonly string[] = line?.match(WORD) ?? [];
  // A sign `&` ends a command that stands before it in the line, and `@` keeps the line from being shown.
  return words
    .slice(words.lastIndexOf('&') + 1, -1)
    .map((word) => word.replace(/^@/, '').replaceAll('"', ''))
    .filter((word) => word !== '');
}
