import type { CursorLine, StandIn } from './cursorLine';
import type { DocumentRecord } from './documentRecord';

/**
 * What is known of an open document. It is the same object as long as the document is, so what somebody remembers of the
 * document can go with it.
 */
export type BlamedDocument = Readonly<
  Pick<DocumentRecord, 'answer' | 'cut' | 'file' | 'head' | 'shownAt'>
>;

/** What the blame answers to whoever shows something beside it. */
export interface Blamed {
  /** The line of the cursor in the active or a shown file editor; nothing where no file of a repository is. */
  cursor(): CursorLine | undefined;
  /** @param uri - The document; nothing for one that was not read. */
  documentOf(uri: string): BlamedDocument | undefined;
  /** Says of a document without a known `HEAD` whether one is still to come, or why there is none. */
  standInOf(uri: string): StandIn;
}
