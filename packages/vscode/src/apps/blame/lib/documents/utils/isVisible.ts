import * as vscode from 'vscode';

/**
 * Tells whether any editor shows a document now.
 * @param document - The document asked about.
 * @returns Whether a visible editor holds it, active or not.
 */
export function isVisible(document: vscode.TextDocument): boolean {
  return vscode.window.visibleTextEditors.some(
    (editor) => editor.document === document,
  );
}
