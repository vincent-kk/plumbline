/** Policy values of the host. Those of the texts follow what git takes for them; the others were chosen without measurement. */
export const POLICY = {
  /**
   * How many times as long as a count of what is not committed took there is none after it. In a large
   * repository one takes most of a second.
   */
  workRestTimes: 5,
  /** The shortest rest between two of them, in milliseconds. */
  workRestMinMs: 500,
  /** Milliseconds without a scroll before the pull requests of the rows are looked up. */
  lookUpDelayMs: 300,
  /** Commits whose pull requests GitHub is asked about at once; more follow as these are answered. */
  lookUpsMax: 25,
  /** Rows whose texts are read as soon as all rows of a graph are there. */
  textsFirst: 10_000,
  /** Rows whose texts are read at once further down. */
  textsInBlock: 5_000,
  /** Rows before the end of what is known at which the next ones are read, in the way of the scroll. */
  textsAhead: 5_000,
  /** Rows whose texts are told in one message; the page takes some milliseconds for them, which is less than a frame. */
  textsInPart: 2_000,
  /**
   * Rows that another graph needs below those that were in sight before it is shown further down. The page can stand up to 16
   * rows lower than it told, since so short a scroll draws nothing, and up to 14 more come into sight when the details of a
   * commit close that the graph lacks.
   */
  rowsBelowSight: 32,
  /** Milliseconds after which the search for a pattern of the user is given up. */
  patternMaxMs: 100,
} as const;
