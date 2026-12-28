/**
 * @param lines - File lines.
 * @param replacements - New text by 1-based line number.
 * @returns The file text with the replacements, ending in a newline.
 */
export function fileText(
  lines: readonly string[],
  replacements: Readonly<Record<number, string>> = {},
): string {
  return (
    lines.map((line, index) => replacements[index + 1] ?? line).join('\n') +
    '\n'
  );
}
