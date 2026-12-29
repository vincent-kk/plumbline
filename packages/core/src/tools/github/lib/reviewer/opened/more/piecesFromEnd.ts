import { filesFromEndField } from '#core/tools/github/constants/openedPull';
import type { FilesFromEnd } from '#core/tools/github/types/openedPull';
import type { AskedPieces } from './askPieces';

/** Makes the question for the last files, or for those before the ones that were read from the end. */
export function piecesFromEnd({ before }: FilesFromEnd): AskedPieces {
  return {
    fields: [
      filesFromEndField(before === undefined ? '' : ', before: $before'),
    ],
    parts: new Set(['viewed']),
    cursors: before === undefined ? {} : { before },
  };
}
