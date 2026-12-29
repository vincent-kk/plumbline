/**
 * What a text or a list may hold. A message of the page beyond one of them is dropped, and a text for
 * the page is cut. Policy values chosen without measurement.
 */
export const LIMITS = {
  /** Characters of a new name; the rules of git for names are checked apart from this. */
  nameMax: 250,
  /** Characters of the message of a tag, a stash or a joined commit. */
  messageMax: 100_000,
  /** Characters of what is looked for. */
  queryMax: 200,
  /** Characters of the name of a reference or a remote that the page repeats. */
  refMax: 1_024,
  /** Characters of a path that the page repeats. */
  pathMax: 16_384,
  /** References named in one message. */
  refsNamedMax: 5_000,
  /** Rows named in one message, one by one. */
  rowsNamedMax: 2_000,
  /** Rows on the screen at once. */
  visibleMax: 500,
  /** Rows before and after those on the screen whose texts are told too. */
  textMargin: 24,
  /** Characters of the title of a commit or a pull request. */
  titleMax: 1_000,
  /** Characters of the name of an author. */
  authorMax: 200,
  /** Characters of what git and hooks said about a run, of which the last ones are told. */
  outputMax: 20_000,
  /** Characters of what is shown at the edge of the window, of what stands behind it, and of what it copies. */
  noteMax: 100_000,
  /** Buttons beside it. */
  noteButtonsMax: 4,
  /** Files listed of one commit or one comparison. */
  filesMax: 1_000,
} as const;
