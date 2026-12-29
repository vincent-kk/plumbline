import { pause } from '#vscode/__tests__/extension/windowHelpers';
import type { Feature } from '../feature';
import { openInPlan } from '../openInPlan';
import { run } from '../run';

/** What can be opened from a line; each opens one tab. */
const COMMANDS = [
  'plumbline.line.openPreviousChange',
  'plumbline.commit.open',
  'plumbline.commit.openPatch',
  'plumbline.file.openAtCommit',
];

/** Opens the comparisons and the documents of a commit from its line, and closes them. */
export const compare: Feature = async (plan, round) => {
  for (const [at, command] of COMMANDS.entries()) {
    // The commit of a line is found by the file in front, which the last tab covered.
    await openInPlan(plan, round * COMMANDS.length + at);
    await run(command);
    await pause(400);
  }
  await run('workbench.action.closeAllEditors');
};
