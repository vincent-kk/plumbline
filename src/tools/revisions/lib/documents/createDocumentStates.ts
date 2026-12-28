import type * as vscode from 'vscode';

type Listener = (uri: vscode.Uri) => void;

/** What is known of the documents of a window. */
export interface DocumentStates {
  /** Notes that the user has opened a document by a command, so that git may fetch for it. */
  press(uri: vscode.Uri): void;
  isPressed(uri: vscode.Uri): boolean;
  /** Takes that back once a fetch for it has failed: another try needs another press. */
  release(uri: vscode.Uri): void;
  /**
   * Notes that a document was closed, and forgets it. Its content is here once it was read. A press on one that had none
   * stays: the user pressed again while it closed, and it is about to be read.
   */
  close(uri: vscode.Uri): void;
  /** Tells of each press. */
  onPressed(listener: Listener): vscode.Disposable;
  /** Notes whether a document shows its content, or only why it could not be read. */
  setRead(uri: vscode.Uri, isRead: boolean): void;
  /** Tells whether it was asked for and could not be read. */
  isUnread(uri: vscode.Uri): boolean;
}

/** Creates them. Nothing is pressed when a window begins, which is when VS Code restores documents. */
export function createDocumentStates(): DocumentStates {
  const pressed = new Set<string>();
  const unread = new Set<string>();
  const listeners = new Set<Listener>();
  return {
    press: (uri) => {
      pressed.add(String(uri));
      listeners.forEach((tell) => tell(uri));
    },
    isPressed: (uri) => pressed.has(String(uri)),
    release: (uri) => void pressed.delete(String(uri)),
    close: (uri) => {
      const wasUnread = unread.delete(String(uri));
      if (!wasUnread) {
        pressed.delete(String(uri));
      }
    },
    onPressed: (listener) => {
      listeners.add(listener);
      return { dispose: () => listeners.delete(listener) };
    },
    setRead: (uri, isRead) => {
      if (isRead) {
        unread.delete(String(uri));
      } else {
        unread.add(String(uri));
      }
    },
    isUnread: (uri) => unread.has(String(uri)),
  };
}
