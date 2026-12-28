import * as vscode from 'vscode';
import { documentStates } from './documentStates';

/**
 * Has to be called before a document is opened at a place. One that stands open unread is a single line, on which VS Code
 * puts the cursor; so the place is chosen again when its content comes. Does nothing for any other document.
 */
export function selectOnceRead(uri: vscode.Uri, place: vscode.Range): void {
  if (!documentStates.isUnread(uri)) {
    return;
  }
  const isIt = (document: vscode.TextDocument) =>
    String(document.uri) === String(uri);
  const listening = vscode.Disposable.from(
    vscode.workspace.onDidChangeTextDocument(({ document }) => {
      if (!isIt(document)) {
        return;
      }
      listening.dispose();
      for (const editor of vscode.window.visibleTextEditors) {
        if (isIt(editor.document)) {
          editor.selection = new vscode.Selection(place.start, place.end);
          editor.revealRange(place, vscode.TextEditorRevealType.InCenter);
        }
      }
    }),
    vscode.workspace.onDidCloseTextDocument(
      (document) => void (isIt(document) && listening.dispose()),
    ),
  );
}
