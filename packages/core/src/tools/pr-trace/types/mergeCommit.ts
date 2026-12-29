import type { Sha } from '#core/tools/git';

/** A merge on the way of a commit into a branch. */
export interface MergeCommit {
  readonly id: Sha;
  /** The first line of its message, as its author wrote it. */
  readonly title: string;
}
