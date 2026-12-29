/**
 * The line count blame gives a document's text: VS Code counts an empty last line after
 * a final line break, and blame does not.
 * @param lineCount - The document's `lineCount`.
 * @param lastLineEmpty - Whether the document's last line is empty.
 */
export function blameLineCount(
  lineCount: number,
  lastLineEmpty: boolean,
): number {
  return lastLineEmpty ? lineCount - 1 : lineCount;
}
