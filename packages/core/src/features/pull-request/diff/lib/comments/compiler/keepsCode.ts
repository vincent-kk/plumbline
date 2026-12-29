import type {
  SourceReading,
  SourceText,
  Span,
} from '#core/features/pull-request/diff/types/sourceText';
import { gapAround } from './gapAround';
import { rulesOf } from './rulesOf';
import { spansMeeting } from './spansMeeting';

/** Other lines for some lines of a text: whole lines without code, or a place that is within no token. */
export interface Replacement extends Span {
  readonly others: string;
}

/**
 * Tells whether every token stays as it is when all of these lines are replaced. A parser that has read a token goes on
 * as before when there are only comments that end, up to the next token. So each space between two tokens is looked
 * at as a whole, with all that is replaced in it.
 * @param replacements - In their order.
 */
export function keepsCode(
  { spans, verbatim }: SourceReading,
  source: SourceText,
  replacements: readonly Replacement[],
): boolean {
  const { text } = source;
  const { isOnlyComments, meaningOf } = rulesOf(source);
  const isBesideText = replacements
    .flatMap(({ start, end }) => [start, end])
    .some(
      (place) =>
        spansMeeting(verbatim, { start: place - 1, end: place + 1 }).length > 0,
    );
  if (isBesideText) {
    return false;
  }
  const gaps = new Map<
    number,
    { readonly end: number; after: string; place: number }
  >();
  for (const { start, end, others } of replacements) {
    const gap = gapAround(spans, start, text.length);
    const { after, place } = gaps.get(gap.start) ?? {
      ...{ after: '', place: gap.start },
    };
    const next = after + text.slice(place, start) + others;
    gaps.set(gap.start, { end: gap.end, after: next, place: end });
  }
  return [...gaps].every(([start, { end, after, place }]) => {
    const whole = after + text.slice(place, end);
    return (
      isOnlyComments(whole, end === text.length) &&
      meaningOf(text.slice(start, end)) === meaningOf(whole)
    );
  });
}
