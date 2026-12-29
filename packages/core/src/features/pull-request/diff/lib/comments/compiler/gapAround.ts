import type { Span } from '#core/features/pull-request/diff/types/sourceText';
import { firstEndingAfter } from './firstEndingAfter';

/**
 * Gives the space between two tokens that a place is in.
 * @param spans - Those of the tokens.
 * @param place - Within none of them.
 * @param length - That of the text.
 */
export function gapAround(
  spans: readonly Span[],
  place: number,
  length: number,
): Span {
  const next = firstEndingAfter(spans, place);
  return {
    start: spans[next - 1]?.end ?? 0,
    end: spans[next]?.start ?? length,
  };
}
