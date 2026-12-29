import {
  IGNORE_FILE_USE,
  type BlameAnswer,
} from '@plumbline/core/tools/blame-engine';
import { PRESENTATION } from '../../constants/presentation';
import type { StatusText } from './statusFor';

/**
 * The status bar note of an answer that used the repository's ignore file (card
 * `bl-9`): applied, or refused by git and left out.
 * @returns The note, or `undefined` when no ignore file was considered.
 */
export function noteFor(answer: BlameAnswer): StatusText | undefined {
  switch (answer.ignoreFile) {
    case IGNORE_FILE_USE.applied:
      return PRESENTATION.status.ignoreRevs;
    case IGNORE_FILE_USE.invalid:
      return PRESENTATION.status.ignoreFileInvalid;
    default:
      return undefined;
  }
}
