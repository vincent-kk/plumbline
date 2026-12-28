/** The rows to place; a piece of the graph's data has these fields. */
export interface LaneInput {
  /** For each row the number of its commit. */
  readonly commits: Uint32Array;
  /** The numbers of the parents of all rows, one row after another. */
  readonly parents: Uint32Array;
  /** Where the parents of row `i` begin; they end where those of `i + 1` begin. */
  readonly parentStarts: Uint32Array;
}

/** Where the rows of one piece are. */
export interface LanePiece {
  /** For each row the lane of its commit, from 0 at the left. */
  readonly lanes: Uint32Array<ArrayBuffer>;
  /**
   * For each row the number of the branch line it is on. Commits that follow each other through
   * their first parents in one lane share it; a colour can be chosen from it.
   */
  readonly lines: Uint32Array<ArrayBuffer>;
  /** The lanes in use at the widest place so far. */
  readonly width: number;
}

/**
 * The lines in the gaps above some rows. A line runs from a commit to one parent. It is told of
 * above a row, because only that row tells where it goes from the row before.
 */
export interface LaneSegments {
  /**
   * Three numbers for each segment: its lane at the row above, its lane at this row, and the
   * number of its branch line.
   */
  readonly segments: Uint32Array<ArrayBuffer>;
  /**
   * Where the segments above the row at place `i` of the asked ones begin, counted in segments;
   * they end where the next do.
   */
  readonly segmentStarts: Uint32Array<ArrayBuffer>;
}

/** Places rows piece by piece, with the result of placing them all at once. */
export interface LaneLayout {
  /** Places the rows that follow those of the calls before. It keeps the arrays it is given. */
  add(rows: LaneInput): LanePiece;
  /**
   * Gives the segments above the rows from `from` up to and without `to`, for the rows a screen
   * shows. All segments at once can be too many: every line that passes a row has one there.
   * @throws RangeError when a row in between was not placed yet.
   */
  segments(from: number, to: number): LaneSegments;
}
