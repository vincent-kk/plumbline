import type { TextPart } from '#vscode/tools/commit-facts';
import type { Span } from './wrapText';

/**
 * Divides the parts of a text among its lines, in one pass, since a message may have thousands of
 * both. A link that is on two lines leads to its whole address from each.
 * @param spans - The lines, in their order.
 */
export function splitParts(
  parts: readonly TextPart[],
  spans: readonly Span[],
): readonly (readonly TextPart[])[] {
  let index = 0;
  let at = 0;
  return spans.map(({ start, end }) => {
    const line: TextPart[] = [];
    let part = parts[index];
    while (part !== undefined && at < end) {
      const text = part.text.slice(Math.max(0, start - at), end - at);
      if (text !== '') {
        line.push({ ...part, text });
      }
      if (at + part.text.length > end) {
        break;
      }
      at += part.text.length;
      index += 1;
      part = parts[index];
    }
    return line;
  });
}
