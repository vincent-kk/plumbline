/**
 * Tells whether the hover answers at a position: only on a line that has one, at or
 * after the end of its text, and never on an empty or blank line.
 * @param lineText - The full text of the line.
 * @param character - The position's column.
 * @param isAnswered - The line is a cursor line, or every line has a hover.
 */
export function shouldHover(
  lineText: string,
  character: number,
  isAnswered: boolean,
): boolean {
  return isAnswered && lineText.trim() !== '' && character >= lineText.length;
}
