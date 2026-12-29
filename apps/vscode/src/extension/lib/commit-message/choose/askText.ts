import * as vscode from 'vscode';
import { MESSAGE_TEXT } from '#vscode/extension/constants/commitMessage';

/**
 * Lets the user write a line, which stays open while they look it up elsewhere.
 * @param password - Whether it is hidden.
 * @returns It without the space around it; nothing when they went away.
 */
export const askText = async (
  prompt: string,
  password = false,
): Promise<string | undefined> =>
  (
    await vscode.window.showInputBox({
      ...{ title: MESSAGE_TEXT.choose.title, prompt, password },
      ignoreFocusOut: true,
    })
  )?.trim();
