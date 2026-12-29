import type { Sha } from '@plumbline/tools/git';

/** How the rows are ordered; a parent comes after its children in each. */
export type GraphOrder =
  /** By commit time. */
  | 'date'
  /** By author time. */
  | 'author-date'
  /** The commits of one line of work together. */
  | 'topology';

/** Which commits are read. */
export interface GraphSelection {
  /** Full commit ids; the rows are these commits and all before them. */
  readonly starts: readonly Sha[];
  /** Those of them that are entries of the stash. */
  readonly stashes: readonly Sha[];
  readonly order: GraphOrder;
  /** Follows only the first parent of each commit. */
  readonly firstParentOnly: boolean;
}

/**
 * The next rows of the graph, as numbers only. A commit is named by a number, given in the order
 * in which commits are first named, by a row or as a parent. So a piece can name a parent whose
 * row comes later, and no piece changes after it was sent. The arrays own their memory, so they
 * may be transferred to another thread or posted to a webview.
 */
export interface GraphPiece {
  /** The place of its first row in the whole graph, from 0. */
  readonly firstRow: number;
  /** For each row the number of its commit. */
  readonly commits: Uint32Array<ArrayBuffer>;
  /** The numbers of the parents of all rows, one row after another, in git's order. */
  readonly parents: Uint32Array<ArrayBuffer>;
  /** Where the parents of row `i` begin in `parents`; they end where those of `i + 1` begin. */
  readonly parentStarts: Uint32Array<ArrayBuffer>;
  /** For each row a sum of `ROW_FLAG`. */
  readonly flags: Uint8Array<ArrayBuffer>;
  /** The number of the first commit that this piece names first. */
  readonly firstNewCommit: number;
  /** The ids of the commits it names first, `idBytes` each, in the order of their numbers. */
  readonly newIds: Uint8Array<ArrayBuffer>;
  /** 20 bytes for SHA-1, 32 for SHA-256. */
  readonly idBytes: 20 | 32;
}
