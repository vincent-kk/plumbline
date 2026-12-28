import type { LineSpan } from '../../types/lineSpan';

/**
 * The lines that get a text of their own (card `len-3`): the visible ranges
 * widened by `margin` lines each way, kept inside the document and merged where they
 * touch or overlap.
 * @param lineCount - The document's line count; the result ends before it.
 * @returns The spans in line order.
 */
export function decorationWindow(
  visible: readonly LineSpan[],
  lineCount: number,
  margin: number,
): LineSpan[] {
  const spans: LineSpan[] = [];
  for (const span of [...visible].sort((a, b) => a.start - b.start)) {
    const start = Math.max(0, span.start - margin);
    const end = Math.min(lineCount - 1, span.end + margin);
    const last = spans.at(-1);
    if (last !== undefined && start <= last.end + 1) {
      spans[spans.length - 1] = {
        start: last.start,
        end: Math.max(last.end, end),
      };
    } else if (start <= end) {
      spans.push({ start, end });
    }
  }
  return spans;
}
