import * as fs from 'node:fs';
import * as path from 'node:path';
import { pause } from '#vscode/__tests__/extension/windowHelpers';
import type { Feature } from '../feature';
import { git } from '../git';
import { openInPlan } from '../openInPlan';
import { run } from '../run';

const NOTES = 'plumbline-notes.txt';

/** Commits outside of VS Code while a file is open, then goes to another branch and back. */
export const changeRepository: Feature = async (plan, round) => {
  const { main, root, side } = plan;
  await openInPlan(plan, round * 11);
  fs.appendFileSync(path.join(root, NOTES), `Round ${round}\n`);
  await git(root, 'add', NOTES);
  await git(root, 'commit', '-q', '-m', `Note round ${round}`);
  await pause(800);
  await git(root, 'checkout', '-q', side);
  await pause(800);
  await git(root, 'checkout', '-q', main);
  await pause(800);
  await run('workbench.action.closeAllEditors');
};
