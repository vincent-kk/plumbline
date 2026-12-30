/** The area of the shared cache this module writes. */
export const ENTRY_NAMESPACE = 'pr';

/** The version of the entry format; it is part of the key and of the value. */
export const ENTRY_FORMAT_VERSION = 4;

/** The fixed parts of the entry layout, which this module's `DETAIL.md` describes. */
export const ENTRY_LAYOUT = {
  magic: Buffer.from('PLPR'),
  headerBytes: 8,
  /**
   * Take 7 for a new kind. Early builds wrote 4, under the key name `mentioned`, and 1.0.2 and before 3 for a local answer, also for one
   * that a shallow clone made wrong. Such entries are passed over and must not be read as something else.
   */
  kinds: { found: 1, none: 2, search: 5, local: 6 },
  /** Flag bits of a local answer. */
  flags: { outer: 1, guardRefused: 2 },
  /** The byte of a search for the second number that has not ended. */
  openSearch: 1,
  /** Added to the count of the pull requests of a found answer. */
  fromTitle: { 'same-time': 16, 'other-time': 32 },
} as const;

/** How long "no pull request" is believed, in seconds (card `prt-8`); a policy value. */
export const NONE_LIFETIME_SECONDS = 86_400;

/**
 * The kinds of an answer about the pull requests of a commit, in the order they are believed (card `prt-8`): one that
 * was found is not taken back by an older "no pull request".
 */
export const STORED_ANSWERS = ['found', 'none'] as const;
