import * as vscode from 'vscode';
import { pause, until } from '#vscode/__tests__/extension/windowHelpers';
import type { Feature } from '../feature';
import { openInPlan } from '../openInPlan';
import { run } from '../run';

const VIEWS = ['commitDetails', 'changedFiles', 'fileHistory', 'lineHistory'];
const LINES = 4;

/** Has the four views beside the code open, goes through some lines and asks for the history of a function. */
export const readHistories: Feature = async (plan, round) => {
  const editor = await openInPlan(plan, round * 3);
  const { document } = editor;
  for (const view of VIEWS) {
    await run(`plumbline.${view}.focus`);
  }
  for (let step = 1; step <= LINES; step++) {
    const line = Math.floor((step / (LINES + 1)) * document.lineCount);
    editor.selection = new vscode.Selection(line, 0, line, 0);
    await pause(700);
  }
  await until('a file history', ({ sideBar }) =>
    sideBar.fileHistory.length > 0 ? true : undefined,
  );
  await run('plumbline.commitDetails.pin');
  await run('plumbline.commitDetails.unpin');
  await run('plumbline.function.showHistory', {
    ...{ uri: document.uri.toString(), name: 'part' },
    ...{ line: 6, lastLine: Math.min(11, document.lineCount - 1) },
  });
  await pause(1_000);
  await run('workbench.action.closeAllEditors');
};
