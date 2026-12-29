import * as assert from 'node:assert/strict';
import * as path from 'node:path';
import * as vscode from 'vscode';
import { blamedText, until } from '#vscode/__tests__/extension/windowHelpers';
import type { WindowPlan } from './feature';
import { run } from './run';

/**
 * Opens one of the files, each time another one, and waits until its line has a commit. `showTextDocument` would have VS Code
 * hold the document for minutes after it was closed, so it is opened as a click in the explorer does.
 * @param turn - Counts the openings of one feature.
 */
export async function openInPlan(
  { files, root }: WindowPlan,
  turn: number,
): Promise<vscode.TextEditor> {
  const file = path.join(root, files[turn % files.length] ?? '');
  const selection = new vscode.Range(10, 0, 10, 0);
  const options = { preview: false, selection };
  await run('vscode.open', vscode.Uri.file(file), options);
  const editor = vscode.window.activeTextEditor;
  assert.equal(editor?.document.uri.fsPath, file, 'another file is open');
  await until(
    `the blame of ${path.basename(file)}`,
    (told) => blamedText(told, file),
    60_000,
  );
  return editor;
}
