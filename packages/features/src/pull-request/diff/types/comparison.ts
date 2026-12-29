import type { Sha } from '@plumbline/tools/git';
import type { Change } from './commentVerdict';
import type { SourceText } from './sourceText';

/** The two commits whose files are compared. */
export interface CommitSpan {
  readonly base: Sha;
  readonly head: Sha;
}

/** Both sides of a file, and all that differs. */
export interface Comparison {
  readonly base: SourceText;
  readonly head: SourceText;
  readonly changes: readonly Change[];
}
