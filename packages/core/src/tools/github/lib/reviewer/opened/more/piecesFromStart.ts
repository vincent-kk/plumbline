import {
  filesField,
  threadsField,
} from '#core/tools/github/constants/openedPull';
import type { PullNext, PullPart } from '#core/tools/github/types/openedPull';
import type { AskedPieces } from './askPieces';

/** Makes the question for the next files from the start and the next conversations, whichever of them are left. */
export function piecesFromStart({ files, threads }: PullNext): AskedPieces {
  return {
    fields: [
      ...(files === undefined ? [] : [filesField(', after: $files')]),
      ...(threads === undefined ? [] : [threadsField(', after: $threads')]),
    ],
    parts: new Set<PullPart>([
      ...(files === undefined ? [] : (['viewed'] as const)),
      ...(threads === undefined ? [] : (['threads'] as const)),
    ]),
    cursors: {
      ...(files !== undefined && { files }),
      ...(threads !== undefined && { threads }),
    },
  };
}
