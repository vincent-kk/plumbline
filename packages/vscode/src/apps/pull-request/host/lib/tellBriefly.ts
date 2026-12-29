import * as vscode from 'vscode';
import { escapeIcons, messageText } from '@plumbline/core/tools/safe-text';
import { BRIEFLY_MS } from '../constants/briefly';

/**
 * Tells the user something in the status bar for a moment, which nobody has to put away. It can name a file of whoever made the
 * pull request.
 */
export const tellBriefly = (message: string): void =>
  void vscode.window.setStatusBarMessage(
    escapeIcons(messageText(message)),
    BRIEFLY_MS,
  );
