import * as vscode from 'vscode';
import type { DocumentRecord } from '../../types/documentRecord';
import { shownEditor } from '../documents/utils/shownEditor';
import { whyNoBlame } from '../status/whyNoBlame';
import { resolveTarget } from './resolveTarget';
import { whyNoCommit } from './whyNoCommit';

/**
 * Tells the user why nothing can be done with the commit of a link's line or of the cursor line. A link to a
 * document that is closed says nothing, since the user may be anywhere by then.
 * @param isOfFile - The act is about the whole file, so that why its blame is missing is said, and nothing of the line.
 * @param editorOf - Gives the editor of the cursor line; `shownFileEditor` for what only files have.
 */
export function tellNoCommit(
  records: ReadonlyMap<string, DocumentRecord>,
  args: unknown,
  isOfFile = false,
  editorOf = shownEditor,
): void {
  const target = resolveTarget(records, args, editorOf);
  const isLink = typeof args === 'object' && args !== null && 'uri' in args;
  if (target === undefined && isLink) {
    return;
  }
  const document = target?.document ?? editorOf(records)?.document;
  const record = document && records.get(document.uri.toString());
  void vscode.window.showInformationMessage(
    isOfFile ? whyNoBlame(record) : whyNoCommit(target, record),
  );
}
