/**
 * Counts the lines of a file's content the way blame numbers them: a last line
 * without LF counts, and empty content has none.
 */
export function countLines(content: Uint8Array): number {
  let count = 0;
  for (const byte of content) {
    if (byte === 0x0a) {
      count += 1;
    }
  }
  return content.length > 0 && content[content.length - 1] !== 0x0a
    ? count + 1
    : count;
}
