import { textWidth } from './textWidth';
import { breakWord } from './utils/breakWord';

/** A part of a text, by its first letter and the one after its last. */
export interface Span {
  readonly start: number;
  readonly end: number;
}

/**
 * Breaks a text into lines of a width, between words, and in a word that is wider than a line.
 * @param text - One line, with single spaces.
 */
export function wrapText(text: string, width: number): readonly Span[] {
  const lines: { start: number; end: number }[] = [];
  let taken = Infinity;
  let start = 0;
  for (const word of text.split(' ')) {
    const more = textWidth(` ${word}`);
    const last = lines.at(-1);
    if (last !== undefined && taken + more <= width) {
      last.end = start + word.length;
      taken += more;
    } else {
      const pieces = textWidth(word) > width ? breakWord(word, width) : [word];
      let from = start;
      for (const piece of pieces) {
        lines.push({ start: from, end: from + piece.length });
        from += piece.length;
      }
      taken = textWidth(pieces.at(-1) ?? '');
    }
    start += word.length + 1;
  }
  return lines;
}
