import { lineText } from './lineText';

const LINE_FEED = 0x0a;

/**
 * Gives one line of a content.
 * @param line - The line, from 1.
 * @returns `undefined` when the content has fewer lines.
 */
export function lineOfContent(
  content: Uint8Array,
  line: number,
): string | undefined {
  let start = 0;
  for (let at = 1; at < line; at += 1) {
    const end = content.indexOf(LINE_FEED, start);
    if (end === -1) {
      return undefined;
    }
    start = end + 1;
  }
  const end = content.indexOf(LINE_FEED, start);
  return start >= content.length
    ? undefined
    : lineText(content.subarray(start, end === -1 ? undefined : end));
}
