import * as vscode from 'vscode';
import { messageText } from '@plumbline/core/tools/safe-text';

/**
 * Tells the user something in a message. It can have the words of a program and the names of files.
 * @param act - What its button says, if it has one.
 * @returns Whether the button was pressed.
 */
export async function tell(text: string, act?: string): Promise<boolean> {
  const buttons = act === undefined ? [] : [{ title: act }];
  const chosen = await vscode.window.showInformationMessage(
    messageText(text),
    ...buttons,
  );
  return chosen !== undefined;
}
