import * as vscode from 'vscode';
import { MESSAGE_TEXT } from '#vscode/extension/constants/commitMessage';

/** Shows one of the lists of the choice, which have one title. */
export const pick = <T extends vscode.QuickPickItem>(
  items: readonly T[],
  placeHolder: string,
): Thenable<T | undefined> =>
  vscode.window.showQuickPick(items, {
    ...{ title: MESSAGE_TEXT.choose.title, placeHolder },
  });
