import type { DocumentRecord } from '../../types/documentRecord';

/**
 * Tells when the lines of a document that are not committed were changed, as far as anybody knows: when its file was written, and now
 * while it has unsaved edits.
 * @param nowSeconds - The present, in Unix seconds.
 * @returns Unix seconds; nothing when the time of the file is not known.
 */
export const changedAt = (
  { writtenAt }: Pick<DocumentRecord, 'writtenAt'>,
  isDirty: boolean,
  nowSeconds: number,
): number | undefined => (isDirty ? nowSeconds : writtenAt);
