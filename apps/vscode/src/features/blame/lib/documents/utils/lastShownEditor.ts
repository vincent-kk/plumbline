import * as vscode from 'vscode';
import type { DocumentRecord } from '#vscode/features/blame/types/documentRecord';

/**
 * Gives the editor that the user was in last among those that are still shown and have a record, or else the first of them.
 * @param isMeant - Tells which records count.
 */
export function lastShownEditor(
  records: ReadonlyMap<string, DocumentRecord>,
  isMeant: (record: DocumentRecord) => boolean,
): vscode.TextEditor | undefined {
  const shown = vscode.window.visibleTextEditors.flatMap((editor) => {
    const record = records.get(editor.document.uri.toString());
    const { lastActive } = record ?? {};
    const at = lastActive?.editor === editor ? lastActive.at : 0;
    return record === undefined || !isMeant(record) ? [] : [{ at, editor }];
  });
  const latest = Math.max(...shown.map(({ at }) => at));
  return shown.find(({ at }) => at === latest)?.editor;
}
