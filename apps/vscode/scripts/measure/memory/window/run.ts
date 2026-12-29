import * as vscode from 'vscode';

/** Runs a command of VS Code or of the extension. */
export const run = (command: string, ...args: unknown[]): Thenable<unknown> =>
  vscode.commands.executeCommand(command, ...args);
