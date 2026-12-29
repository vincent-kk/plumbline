/**
 * One edit of a file's lines: `removed` lines from `start` are replaced by `inserted`
 * new ones. The values are integers; a negative value counts as 0.
 */
export interface LineEdit {
  /** The 0-based line where the edit starts. */
  readonly start: number;
  /** The lines removed from `start` on. */
  readonly removed: number;
  /** The lines inserted at `start`. */
  readonly inserted: number;
}
