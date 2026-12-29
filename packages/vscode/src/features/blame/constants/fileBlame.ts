/** The policy values of whole-file blame (cards `len-3`, `len-19`). */
export const FILE_BLAME = {
  /** The upper ages, in days, of the first four age bands; older changes fall in the fifth. */
  ageDays: [7, 30, 90, 365],
  /** Lines above and below the visible ranges that also get their place in the column of commits. */
  marginLines: 100,
  /** How many of these are left when it is drawn again, so that not every step of a scroll passes it anew. */
  slackLines: 50,
  /** Seconds after which the ages in the column are told anew, once it is looked at again. */
  agesKeptSeconds: 60,
} as const;

/** The styles of whole-file blame, the values of `plumbline.fileBlame.style`. */
export const FILE_BLAME_STYLE = {
  /** Age bands, and the text at the end of the cursor line. */
  bands: 'bands',
  /** Age bands, and the column of commits left of the code. */
  bandsAndCommits: 'bandsAndCommits',
} as const;

/** One of `FILE_BLAME_STYLE`. */
export type FileBlameStyle =
  (typeof FILE_BLAME_STYLE)[keyof typeof FILE_BLAME_STYLE];
