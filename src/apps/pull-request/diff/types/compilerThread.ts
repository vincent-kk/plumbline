import type {
  JudgedChanges,
  NotJudged,
  WithoutComments,
} from './commentVerdict';
import type { Comparison } from './comparison';
import type { SourceText } from './sourceText';

/** What the thread of the compiler is asked. */
export type CompilerQuestion =
  | { readonly kind: 'judge'; readonly comparison: Comparison }
  | {
      readonly kind: 'strip';
      readonly base: SourceText;
      readonly head: SourceText;
    };

/** What it answers, the same kind of answer to the same kind of question. */
export type CompilerAnswer = JudgedChanges | WithoutComments | NotJudged;

/** The thread in which the compiler runs, so that it never holds up the extension host. */
export interface CompilerThread {
  /**
   * Asks for one text at a time, in the order of the calls.
   * @returns Nothing when the thread is not started any more. A text at which it died, or that it did not answer in
   *   time, is one that it cannot read.
   */
  ask(question: CompilerQuestion): Promise<CompilerAnswer | undefined>;
  dispose(): void;
}
