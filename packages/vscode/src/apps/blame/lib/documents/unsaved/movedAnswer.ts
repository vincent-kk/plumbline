import {
  BLAME_SOURCE,
  type BlameAnswer,
  type FileBlame,
} from '@plumbline/core/tools/blame-engine';

/**
 * Gives an answer for a text that was edited since: its table after the edits, and what else is still true of it.
 * @param answer - The answer of the text before.
 * @param blame - Its table, moved along the edits.
 */
export const movedAnswer = (
  { ignoreFile }: BlameAnswer,
  blame: FileBlame,
): BlameAnswer => ({
  ...{ blame, source: BLAME_SOURCE.unsaved },
  ...(ignoreFile !== undefined && { ignoreFile }),
});
