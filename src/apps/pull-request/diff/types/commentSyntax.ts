/** How a comment over several lines is written; both are plain text. */
export interface BlockForm {
  readonly start: string;
  readonly end: string;
  /** Another one can begin within it, and each has to end. */
  readonly nests?: boolean;
}

/**
 * How a string, or anything else in which the marks of comments mean nothing, is written. All but the last of `code` are
 * regular expressions, in which `$1` stands for what the first group of `start` found.
 */
export interface StringForm {
  readonly start: string;
  /** Missing when `start` finds the whole of it. */
  readonly end?: string;
  /** What is passed over before `end` is looked for. */
  readonly escape?: string;
  /** Whether it can go over the end of a line. */
  readonly lines?: boolean;
  /** Where code begins within it, and the bracket at which that ends. */
  readonly code?: readonly [start: string, end: string];
}

/** How the comments of a language are told from its code. */
export interface CommentSyntax {
  /** The endings of its files, each with its dot. */
  readonly endings: readonly string[];
  /** What begins a comment up to the end of the line, as plain text. */
  readonly line?: readonly string[];
  readonly block?: readonly BlockForm[];
  /** Of two that begin at the same place the first counts, and before a comment. */
  readonly strings?: readonly StringForm[];
  /** Regular expressions: a comment in which one is found tells a program something. */
  readonly keep?: readonly string[];
  /** Regular expressions: a file in which one is found is not judged. */
  readonly unless?: readonly string[];
}
