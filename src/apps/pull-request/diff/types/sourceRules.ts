import type { SourceReading } from './sourceText';

/** What tells the comments of a file from its code. */
export interface SourceRules {
  /** @returns Nothing for a text that cannot be read for certain. */
  read(text: string): SourceReading | undefined;
  /**
   * Tells whether a space between two tokens holds nothing but comments that end.
   * @param isLast - No token comes after it.
   */
  isOnlyComments(space: string, isLast: boolean): boolean;
  /** Tells whether a comment tells a program something, such as a linter. */
  isDirective(comment: string): boolean;
  /** Gives what a compiler takes from the comments of a space, for a comparison with others. */
  meaningOf(space: string): string;
  /** Tells whether a comment stays in a text without comments. */
  isKept(comment: string): boolean;
  /** Whether a line with code stays whole in a text without comments. */
  readonly keepsLinesOfCode: boolean;
}
