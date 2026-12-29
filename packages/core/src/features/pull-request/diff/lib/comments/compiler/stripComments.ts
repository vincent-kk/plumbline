import type {
  SourceText,
  Span,
} from '#core/features/pull-request/diff/types/sourceText';
import { firstEndingAfter } from './firstEndingAfter';
import { lineStartsOf } from './lineStartsOf';
import { rulesOf } from './rulesOf';

/** Joins what stood before and after a comment, so that no two words become one. */
function join(before: string, after: string): string {
  if (after.trim() === '') {
    return before.trimEnd();
  }
  return /\S$/.test(before) && /^\S/.test(after)
    ? `${before} ${after}`
    : /\s$/.test(before)
      ? before + after.trimStart()
      : before + after;
}

/** A text without its comments. */
export interface StrippedText {
  readonly text: string;
  /** For each of its lines, counted from 0, the one that it was. */
  readonly lines: readonly number[];
}

/**
 * Takes the comments out of a text, but for those that tell a program something. A line that held nothing else is gone; a line that was empty
 * stays, and so does the end of each line with code, since it can end a statement. Where only the marks of a language are
 * known, a line with code stays whole.
 * @returns Nothing for a text that cannot be read as code.
 */
export function stripComments(source: SourceText): StrippedText | undefined {
  const { text } = source;
  const { isKept, keepsLinesOfCode, read } = rulesOf(source);
  const reading = read(text);
  if (reading === undefined) {
    return undefined;
  }
  const isAlone = ({ start, end }: Span) => !isKept(text.slice(start, end));
  /** A directive can speak of the comments beside it, as the mark before an example of many lines does. */
  const near = ({ start }: Span) => firstEndingAfter(reading.spans, start);
  const kept = new Set(
    keepsLinesOfCode
      ? reading.comments.filter((one) => !isAlone(one)).map(near)
      : [],
  );
  const comments = reading.comments.filter(
    (one) => isAlone(one) && !kept.has(near(one)),
  );
  const starts = lineStartsOf(text);
  let next = 0;
  const left = starts.slice(0, -1).map((start, line) => {
    const whole = text.slice(start, starts[line + 1]);
    const ending = /\r?\n?$/.exec(whole)?.[0] ?? '';
    const end = start + whole.length - ending.length;
    while ((comments[next]?.end ?? Infinity) <= start) {
      next += 1;
    }
    const here = [];
    for (let at = next; (comments[at]?.start ?? Infinity) < end; at += 1) {
      here.push(comments[at]!);
    }
    if (here.length === 0) {
      return whole;
    }
    let place = start;
    let rest: string | undefined;
    for (const comment of [...here, { start: end, end }]) {
      const part = text.slice(place, Math.max(place, comment.start));
      rest = rest === undefined ? part : join(rest, part);
      place = Math.min(end, comment.end);
    }
    if (!rest?.trim()) {
      return '';
    }
    return keepsLinesOfCode ? whole : rest + ending;
  });
  return {
    text: left.join(''),
    lines: left.flatMap((one, line) => (one === '' ? [] : line)),
  };
}
