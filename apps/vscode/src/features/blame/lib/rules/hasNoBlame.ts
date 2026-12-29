import type { DocumentRecord } from '../../types/documentRecord';

/**
 * Tells whether a document is known to have no blame. While the first one is on its way, or that of unsaved text, it is
 * not, so that what is offered for a file with a blame does not go and come back as files are opened.
 * @param record - What is known of the document; nothing when it is no file.
 */
export const hasNoBlame = (record: DocumentRecord | undefined): boolean =>
  record === undefined ||
  (record.isSettled === true &&
    record.answer === undefined &&
    record.unsavedText !== 'awaited');
