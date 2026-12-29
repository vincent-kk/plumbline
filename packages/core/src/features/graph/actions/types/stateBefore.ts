import type { GraphOperation } from '#core/features/graph/data';

/** What a run finds before its first call, by which its answer tells what came of it and what was there. */
export interface StateBefore {
  /** What git was in the middle of. */
  readonly operation?: GraphOperation;
  /** How many files were in conflict; missing for an operation that can leave none, which does not wait for the count. */
  readonly conflicted?: number;
}
