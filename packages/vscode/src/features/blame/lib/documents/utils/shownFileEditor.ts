import * as vscode from 'vscode';
import type { DocumentRecord } from '#vscode/features/blame/types/documentRecord';
import { FILE_SCHEME } from '@plumbline/core/tools/repo';
import { lastShownEditor } from './lastShownEditor';

/**
 * Gives the active editor. When that is no file on the disk, such as the output or a version in a comparison, it is the editor of
 * a file that the user was in last among those that are still shown, or else the first of them. For where the user is, in
 * whatever document, there is `shownEditor`.
 */
export function shownFileEditor(
  records: ReadonlyMap<string, DocumentRecord>,
): vscode.TextEditor | undefined {
  const active = vscode.window.activeTextEditor;
  return active?.document.uri.scheme === FILE_SCHEME
    ? active
    : lastShownEditor(records, ({ shows }) => shows === undefined);
}
