import type { CommentSyntax } from './commentSyntax';

/** One side of a changed file. */
export interface SourceText {
  /** Its path; the ending tells the language. */
  readonly name: string;
  readonly text: string;
  /** How its comments are written; missing for a language that the compiler reads. */
  readonly syntax?: CommentSyntax;
}

/** A part of a text; `end` is the place after it. */
export interface Span {
  readonly start: number;
  readonly end: number;
}

/** What of a text is code and what is comment. */
export interface SourceReading {
  /** Where every token of the code is, in their order. */
  readonly spans: readonly Span[];
  readonly comments: readonly Span[];
  /**
   * Beside these a comment is none: the text of JSX, the line that names the program, and the end of a line that goes on
   * in the next one.
   */
  readonly verbatim: readonly Span[];
}
