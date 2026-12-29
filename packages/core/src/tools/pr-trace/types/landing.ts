import type { LANDING } from '../constants/landings';
import type { MergeCommit } from './mergeCommit';

/** How a commit came into a branch. */
export interface Landing {
  readonly way: (typeof LANDING)[keyof typeof LANDING];
  /** The merges that brought it, the one on the branch itself first; empty unless it was merged. */
  readonly merges: readonly MergeCommit[];
}
