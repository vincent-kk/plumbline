import type { CommentSyntax } from '#core/features/pull-request/diff/types/commentSyntax';
import type {
  SourceReading,
  Span,
} from '#core/features/pull-request/diff/types/sourceText';
import { createMarks } from './createMarks';
import { createSkipping } from './createSkipping';

/** Some programs end a line there, and git does not: their numbers of lines differ. */
const ODD_LINE_END = /\r(?!\n)|[\u0085\u2028\u2029]/;
/** The line that names the program, as the first one of a file. */
const PROGRAM = /^\ufeff?#![ \t]*\/[^\n]*/;
/** Anything else is code, also a space that not every language knows. */
const WORDS = /[^ \t\r\n\f\v]+/g;
/** Has the next line go on with this one, so that an empty line or a comment there is not one by itself. */
const GOES_ON = /\\[ \t]*\r?\n/g;

/**
 * Tells the code of a text from its comments by what is known of the language. It knows no grammar: only strings and
 * comments, so that no mark of the one is taken for the other.
 * @returns Nothing for a text in which a string or a comment does not end, or that `unless` speaks of.
 */
export function readBySyntax(
  text: string,
  syntax: CommentSyntax,
): SourceReading | undefined {
  if (
    ODD_LINE_END.test(text) ||
    syntax.unless?.some((one) => new RegExp(one, 'm').test(text))
  ) {
    return undefined;
  }
  const marks = createMarks(text, syntax);
  const skip = createSkipping(text, marks);
  const spans: Span[] = [];
  const comments: Span[] = [];
  const verbatim: Span[] = [];
  const addCode = (start: number, end: number) => {
    const code = text.slice(start, end);
    for (const { 0: word, index } of code.matchAll(WORDS)) {
      if (word !== '\ufeff' || start + index > 0) {
        spans.push({ start: start + index, end: start + index + word.length });
      }
    }
    for (const { 0: found, index } of code.matchAll(GOES_ON)) {
      verbatim.push({
        ...{ start: start + index, end: start + index + found.length },
      });
    }
  };
  let place = PROGRAM.exec(text)?.[0].length ?? 0;
  if (place > 0) {
    const program = { start: 0, end: place };
    spans.push(program);
    verbatim.push(program);
  }
  for (;;) {
    const mark = marks.next(place);
    if (mark === undefined) {
      addCode(place, text.length);
      return { spans, comments, verbatim };
    }
    const start = mark.found.index;
    const end = skip(mark);
    if (end === undefined) {
      return undefined;
    }
    addCode(place, start);
    (mark.kind === 'string' ? spans : comments).push({ start, end });
    place = end;
  }
}
