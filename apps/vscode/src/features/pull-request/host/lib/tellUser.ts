import * as vscode from 'vscode';
import { messageText } from '@plumbline/core/tools/safe-text';

/** Tells the user something in a message. It can name a file of whoever made the pull request. */
export const tellUser = (message: string): void =>
  void vscode.window.showInformationMessage(messageText(message));
