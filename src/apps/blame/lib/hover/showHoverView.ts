import * as vscode from 'vscode';
import type { DocumentRecord } from '../../types/documentRecord';
import { shownEditor } from '../documents/utils/shownEditor';
import type { HoverViews } from './createHoverView';
import { readAskedView } from './utils/readAskedView';

/**
 * Closes the hover and shows it again in another view, since VS Code cannot change one that is
 * open. VS Code shows a hover at the cursor, so the cursor goes first to where the line has one.
 * @param records - The open documents' records, by URI.
 * @param hasColumn - Tells whether an editor has the column of commits.
 * @param args - An `AskedView` of the active document, or of the one that the status bar tells of while
 *   something else is active, which is made active then. Anything else does nothing.
 */
export async function showHoverView(
  records: ReadonlyMap<string, DocumentRecord>,
  views: HoverViews,
  hasColumn: (editor: vscode.TextEditor) => boolean,
  args: unknown,
): Promise<void> {
  const view = readAskedView(args);
  const shown = shownEditor(records);
  if (
    view === undefined ||
    shown?.document.uri.toString() !== view.uri ||
    view.line < 0 ||
    view.line >= shown.document.lineCount
  ) {
    return;
  }
  const isActive = shown === vscode.window.activeTextEditor;
  const { document, viewColumn } = shown;
  const editor = isActive
    ? shown
    : await vscode.window.showTextDocument(
        document,
        viewColumn === undefined ? {} : { viewColumn },
      );
  await vscode.commands.executeCommand('editor.action.hideHover');
  const { end, start } = editor.document.lineAt(view.line).range;
  // The column of commits is at the beginning of a line, where the hover was open.
  const at = hasColumn(editor) ? start : end;
  editor.selection = new vscode.Selection(at, at);
  views.ask(view);
  await vscode.commands.executeCommand('editor.action.showHover', {
    // Without the focus it would close, as the pointer is not over it.
    focus: 'autoFocusImmediately',
  });
}
