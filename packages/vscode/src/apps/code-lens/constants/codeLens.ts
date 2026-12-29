/** The words of the code lenses (card `len-18`). */
export const CODE_LENS_TEXT = {
  /** What pressing the authors does. */
  authorsTip: 'Show Function History',
  and: 'and',
  /** Singular and plural. */
  other: ['other', 'others'],
} as const;

/** When the code lenses are drawn. */
export const CODE_LENS_POLICY = {
  /**
   * Milliseconds that code lenses are held back at most while a text that was written anew is blamed; those of other
   * extensions wait with them.
   */
  waitMs: 3000,
  /** Milliseconds from an answer about a pull request to the redraw of the lenses. */
  redrawMs: 100,
} as const;

/** The forms of the code lenses, the values of `plumbline.codeLens.form` (card `len-18`). */
export const CODE_LENS_FORM = {
  /** Who made the latest change, when, and its pull request. */
  recentChangeAndAuthors: 'recentChangeAndAuthors',
  /** When it was, and its pull request. */
  recentChange: 'recentChange',
} as const;

/** One of `CODE_LENS_FORM`. */
export type CodeLensForm = (typeof CODE_LENS_FORM)[keyof typeof CODE_LENS_FORM];
