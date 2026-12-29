import * as vscode from 'vscode';

/**
 * Tells whether the lines of a document wrap, by the settings for its language. What the user changed for one editor alone, by
 * `Toggle Word Wrap`, VS Code tells no extension.
 */
export const wrapsLines = (document: vscode.TextDocument): boolean =>
  vscode.workspace
    .getConfiguration('editor', document)
    .get('wordWrap', 'off') !== 'off';
