import * as vscode from 'vscode';
import { hoverAt, pause } from '#vscode/__tests__/extension/windowHelpers';
import type { Feature } from '../feature';
import { openInPlan } from '../openInPlan';
import { run } from '../run';

const FILES = 5;
const LINES = 8;

/** Reads some files: the cursor goes down, the lines are hovered, and the heatmap is on for a while. */
export const readFiles: Feature = async (plan, round) => {
  for (let file = 0; file < FILES; file++) {
    const editor = await openInPlan(plan, round * FILES + file);
    const { document } = editor;
    for (let step = 1; step <= LINES; step++) {
      const line = Math.floor((step / LINES) * (document.lineCount - 1));
      editor.selection = new vscode.Selection(line, 0, line, 0);
      editor.revealRange(new vscode.Range(line, 0, line, 0));
      await pause(40);
      if (step % 4 === 0) {
        await hoverAt(document.uri, line, document.lineAt(line).text.length);
      }
    }
    await run('plumbline.fileBlame.toggle');
    await pause(150);
    await run('plumbline.fileBlame.toggle');
  }
  await run('workbench.action.closeAllEditors');
};
