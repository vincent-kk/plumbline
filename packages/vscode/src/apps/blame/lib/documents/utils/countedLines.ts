import type * as vscode from 'vscode';
import { blameLineCount } from '../../edits/blameLineCount';

/** The lines of a document as blame counts them, without the empty one after a final line break. */
export function countedLines(document: vscode.TextDocument): number {
  const { lineCount } = document;
  const last = document.lineAt(lineCount - 1);
  return blameLineCount(lineCount, last.text.length === 0);
}
