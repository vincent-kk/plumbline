import { GIT_OPTION } from '#core/tools/git';
import { COMMIT_FIELDS_FORMAT } from '../../constants/gitTexts';

/** Prints the parents before the fields of an entry, and after them the letter and the paths. */
export const FILE_HISTORY_FORM: readonly string[] = [
  GIT_OPTION.nulTerminated,
  '--name-status',
  COMMIT_FIELDS_FORMAT.replace('--format=', '--format=%P%x00'),
];
