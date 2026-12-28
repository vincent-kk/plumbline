import * as vscode from 'vscode';
import { REVIEW_TEXT } from '../constants/presentation';

/**
 * Tells why something that the user wrote is not kept, or not shown any more, and offers it to be copied: the box or the
 * field that it was in does not have it by then.
 */
export async function giveBack(reason: string, body: string): Promise<void> {
  const { copy } = REVIEW_TEXT;
  const { showWarningMessage } = vscode.window;
  const chosen = await showWarningMessage(reason, { title: copy });
  if (chosen?.title === copy) {
    await vscode.env.clipboard.writeText(body);
  }
}
