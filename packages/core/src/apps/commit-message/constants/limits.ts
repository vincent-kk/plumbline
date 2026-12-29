/** The most characters of the changes in one question. */
export const MOST_CHARACTERS = 100_000;

/** The most characters of the list of files, which comes before the changes. */
export const MOST_LIST_CHARACTERS = 20_000;

/** The most characters of one line; the rest of a longer one says little. */
export const MOST_LINE_CHARACTERS = 1_000;

/** The most bytes of all patches that are kept while git writes them. */
export const MOST_KEPT_BYTES = 16 * 1024 * 1024;

/** The most characters that are kept of one file: more would be cut anyway. */
export const MOST_KEPT_OF_FILE = 2 * MOST_CHARACTERS;

/** The most bytes of an untracked file that is read. */
export const MOST_FILE_BYTES = 1024 * 1024;

/** The most untracked files that are read; of more, each would have a few lines only. */
export const MOST_NEW_FILES = 300;

/** A file gets no smaller share of the room than this many characters, or nothing. */
export const LEAST_SHARE = 400;

/** How many commits show the form of a message, and the most characters of each. */
export const COMMITS = { count: 10, characters: 1_500 } as const;

/** The most characters of an answer that is taken for a message. */
export const MOST_ANSWER = 5_000;
