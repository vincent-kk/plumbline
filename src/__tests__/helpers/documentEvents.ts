/**
 * What VS Code 1.151.1 tells of a document for each act of a user, in its order: how many changes an event has or what
 * else it is, and the version and the state of the document then, `closed` when it says `isClosed`. A file is opened with version 1. `FakeDocument` is
 * held to this by the unit tests and VS Code by `extension/documentEventsWindow.ts`: when the window fails, the row is
 * corrected here, and then `FakeDocument`.
 */
export const DOCUMENT_EVENTS = {
  letters: '1 v2 clean, 0 v2 dirty, 1 v3 dirty',
  typingBack: '1 v3 dirty',
  undoToClean: '1 v3 dirty, 0 v3 clean',
  undoToChanged: '1 v4 dirty',
  undoPastSave: '1 v3 clean, 0 v3 dirty',
  save: '0 v2 clean, 0 v2 clean, save v2 clean',
  saveUnchanged: '0 v1 clean, save v1 clean',
  revert: '1 v3 clean, 0 v3 clean',
  overwrite: '1 v2 clean',
  language: 'close v1 clean, open v1 clean',
  languageChanged: 'close v2 dirty, open v2 dirty',
  close: 'close v1 clean closed',
  closeChanged: '1 v3 clean, 0 v3 clean, close v3 clean closed',
} as const;
