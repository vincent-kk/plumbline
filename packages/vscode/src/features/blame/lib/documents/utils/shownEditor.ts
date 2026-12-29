import * as vscode from 'vscode';
import type { DocumentRecord } from '#vscode/features/blame/types/documentRecord';
import { FILE_SCHEME } from '@plumbline/core/tools/repo';
import { lastShownEditor } from './lastShownEditor';

/**
 * Gives the editor that the user is in, of a file or of a version of one. When the active one is neither, such as the output,
 * it is the one that they were in last among those that are still shown, or else the first of them.
 */
export function shownEditor(
  records: ReadonlyMap<string, DocumentRecord>,
): vscode.TextEditor | undefined {
  const active = vscode.window.activeTextEditor;
  const uri = active?.document.uri;
  return uri?.scheme === FILE_SCHEME || records.has(uri?.toString() ?? '')
    ? active
    : lastShownEditor(records, () => true);
}
