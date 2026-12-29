import * as vscode from 'vscode';
import { permitFetch } from '../documents/permitFetch';
import { selectOnceRead } from '../documents/selectOnceRead';

/** VS Code's command for the comparison of one file. */
const DIFF_COMMAND = 'vscode.diff';

/**
 * Compares two documents in an editor of their own, for a press of the user: git may fetch what a partial clone lacks
 * of them.
 * @param title - The title of the editor.
 * @param place.line - Where the cursor goes on the right side, counted from 0; it stays at the top without one.
 * @param place.keepsFocus - The focus stays where the press was.
 */
export async function compare(
  left: vscode.Uri,
  right: vscode.Uri,
  title: string,
  { keepsFocus, line }: { line?: number | undefined; keepsFocus?: true } = {},
): Promise<void> {
  const place =
    line === undefined ? undefined : new vscode.Range(line, 0, line, 0);
  permitFetch(left, right);
  if (place !== undefined) {
    selectOnceRead(right, place);
  }
  await vscode.commands.executeCommand(DIFF_COMMAND, left, right, title, {
    preview: true,
    ...(keepsFocus && { preserveFocus: true }),
    ...(place && { selection: place }),
  });
}
