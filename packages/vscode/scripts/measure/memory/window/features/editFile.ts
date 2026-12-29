import * as vscode from 'vscode';
import { pause } from '#vscode/__tests__/extension/windowHelpers';
import type { Feature } from '../feature';
import { openInPlan } from '../openInPlan';
import { run } from '../run';

const LETTERS = 12;

/** Types some letters into a file, saves it, and takes them back. */
export const editFile: Feature = async (plan, round) => {
  const editor = await openInPlan(plan, round * 7);
  const line = Math.min(5, editor.document.lineCount - 1);
  for (let letter = 0; letter < LETTERS; letter++) {
    await editor.edit((edit) =>
      edit.insert(new vscode.Position(line, letter), 'x'),
    );
    await pause(40);
  }
  await editor.document.save();
  await pause(400);
  await editor.edit((edit) =>
    edit.delete(new vscode.Range(line, 0, line, LETTERS)),
  );
  await editor.document.save();
  await run('workbench.action.closeAllEditors');
};
