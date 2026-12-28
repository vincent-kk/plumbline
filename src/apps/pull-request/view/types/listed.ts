import type { FileRow } from './told';

/** What a folder tells of the files in sight below it, and what a press on its box does. */
export interface FolderState {
  readonly read: number;
  readonly box: 'on' | 'off' | 'mixed' | 'unknown';
  /** Whether a press marks them as viewed or takes that back. */
  readonly isViewed: boolean;
}

/** A folder with all that is in sight below it, however deep. */
export interface ListedFolder extends FolderState {
  /** The names of several folders when it shares its row with those that hold nothing else. */
  readonly name: string;
  readonly path: string;
  readonly children: readonly Listed[];
  /** How many files are in sight below it. */
  readonly count: number;
  /** How many files below it are hidden. */
  readonly hidden: number;
}

/** A folder or a file, as the files are listed. */
export type Listed = ListedFolder | { readonly file: FileRow };

/**
 * What was told together with the files of a list. A row shows it and acts on it, whatever the page has been told by the time that
 * the row comes into sight or is pressed: the user saw no other.
 */
export interface ToldWith {
  /** The commit at whose end they were read. */
  readonly head: string;
  /** The commit whose files they are; empty for all changes. */
  readonly of: string;
  /** Whether they can be marked as viewed. */
  readonly hasBoxes: boolean;
}

/** One row of a list, as the keys move among them. */
export interface RowPlace {
  /** From 1; 0 in a list without levels. */
  readonly level: number;
  /** Whether what is below it is shown; missing for a row that holds nothing. */
  readonly isOpen?: boolean;
}

/** A row of the files, with its place among those that stand beside it in the same folder. */
export interface ListedRow extends RowPlace {
  readonly item: Listed;
  /** From 1. */
  readonly place: number;
  /** How many there are. */
  readonly among: number;
}

/** Rows from `from` up to and without `to`. */
export interface RowRange {
  readonly from: number;
  readonly to: number;
}
