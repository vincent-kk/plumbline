/** A place in what a commit changed, as the commit has it. */
export interface ChangePlace {
  /** The path of a file, read as UTF-8. */
  readonly path: string;
  /** Counted from 1; the file alone without one. */
  readonly line?: number | undefined;
}
