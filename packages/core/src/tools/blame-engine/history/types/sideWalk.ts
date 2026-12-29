import type { GitError, Result, Sha } from '#core/tools/git';

/** Runs one read call of the walk with its options, and counts it. */
export type Ask = (
  args: readonly string[],
) => Promise<Result<Uint8Array, GitError>>;

/** A commit and its parents, in the order of `log`. */
export type Lineage = readonly [commit: Sha, ...parents: Sha[]];

/** What a commit did to the file: git's letter for it, and the path, after the former one when it is another. */
export interface PathChange {
  readonly letter: string;
  readonly paths: readonly string[];
}

/** What all commits did to one path. */
export interface PathChanges {
  /** The letter for each commit with one parent or none. */
  readonly letters: ReadonlyMap<Sha, string>;
  /** The commits, merges too, that have the path where a parent has not, with the number of such parents. */
  readonly added: ReadonlyMap<Sha, number>;
  /** Whether a merge is among these. */
  readonly isMergedIn: boolean;
}
