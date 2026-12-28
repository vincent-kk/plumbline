import { COMMIT_FIELDS_FORMAT } from '../../constants/gitTexts';

/** The most output read for the history of a line, which holds every version of its text. */
export const LINE_HISTORY_BYTES_MAX = 4 * 1024 * 1024;

/**
 * The form of the patches: with the usual letters before the paths, and also for a file with a
 * NUL byte, of which git would else tell no place.
 */
export const LINE_PATCH: readonly string[] = ['--default-prefix', '--text'];

/** Starts the output of a commit: no line of a patch begins with it. */
export const ENTRY_MARK = '\0';

/** Prints the mark, the parents and the fields of an entry, separated by NUL bytes. */
export const LINE_FORMAT = COMMIT_FIELDS_FORMAT.replace(
  '--format=',
  '--format=%x00%P%x00',
);
