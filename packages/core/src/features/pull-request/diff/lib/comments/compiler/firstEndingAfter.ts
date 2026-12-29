import type { Span } from '#core/features/pull-request/diff/types/sourceText';

/**
 * Finds the first span that ends after a place; their number when none does.
 * @param spans - In their order, none over another.
 */
export function firstEndingAfter(
  spans: readonly Span[],
  place: number,
): number {
  let [from, to] = [0, spans.length];
  while (from < to) {
    const middle = (from + to) >> 1;
    if ((spans[middle]?.end ?? 0) > place) {
      to = middle;
    } else {
      from = middle + 1;
    }
  }
  return from;
}
