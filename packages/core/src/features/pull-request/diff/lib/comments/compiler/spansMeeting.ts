import type { Span } from '#core/features/pull-request/diff/types/sourceText';
import { firstEndingAfter } from './firstEndingAfter';

/**
 * Lists the spans that have a part in common with another one, or that a place without a length is within.
 * @param spans - In their order, none over another.
 */
export function spansMeeting(
  spans: readonly Span[],
  { start, end }: Span,
): readonly Span[] {
  const found: Span[] = [];
  for (
    let at = firstEndingAfter(spans, start);
    (spans[at]?.start ?? Infinity) < end;
    at += 1
  ) {
    found.push(spans[at]!);
  }
  return found;
}
