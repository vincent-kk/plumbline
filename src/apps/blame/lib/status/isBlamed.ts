import type { DocumentRecord } from '../../types/documentRecord';

/** Tells whether a document has a blame, or one is on its way: whole-file blame can be shown then. */
export const isBlamed = (record: DocumentRecord | undefined): boolean =>
  record?.answer !== undefined || record?.blaming !== undefined;
