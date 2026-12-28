/** Which files of a comparison are open, by their places in the order of git. */
export interface PageRange {
  /** The place of the first one, counted from 0. */
  readonly start: number;
  /** The place behind the last one. */
  readonly end: number;
  /** How many files the comparison has with those that are not open. */
  readonly total: number;
}

/** The files that are opened side by side at once. */
export interface FilePage<T> extends PageRange {
  readonly files: readonly T[];
}

/** To which side of the open files a press goes. */
export type PageWay = 'previous' | 'next';
