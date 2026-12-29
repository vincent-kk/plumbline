/** The repository's ignore file, at the worktree's top (card `bl-9`). */
export const IGNORE_REVS_FILE = '.git-blame-ignore-revs';

/**
 * The starts of git's messages, under `LC_ALL=C`, for an ignore file it cannot read or
 * whose line names no object; both end the blame with exit 128.
 */
export const IGNORE_FILE_REFUSALS: readonly string[] = [
  'fatal: invalid object name: ',
  'fatal: could not open object name list: ',
];

/** The version of the entry byte layout in `DETAIL.md`; part of every key (card `bl-6`). */
export const ENTRY_FORMAT_VERSION = 1;

/** The cache namespace of blame entries. */
export const BLAME_NAMESPACE = 'blame';

/** The commit id git gives lines that are not committed. */
export const ZERO_SHA_PATTERN = /^0+$/;
