/** Room between two rows for what is told of a commit. */
export interface Gap {
  /** The row it lies under. */
  readonly after: number;
  readonly height: number;
}

/** Rows from `from` up to and without `to`. */
export interface RowRange {
  readonly from: number;
  readonly to: number;
}

/** What of the list is in sight, in pixels. */
export interface ListView {
  readonly scrollTop: number;
  readonly height: number;
}
