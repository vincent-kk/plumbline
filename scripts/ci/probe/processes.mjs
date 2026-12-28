import { spawn } from 'node:child_process';
import * as path from 'node:path';
import { performance } from 'node:perf_hooks';
import {
  endByForce,
  IS_WINDOWS,
  listProcesses,
  startedSince,
  treeOf,
} from './processList.mjs';
import { makeRepository, waitForFile } from './repository.mjs';

/** Shows the tree of each git while its hook waits, and how long a list of all processes takes. */
export async function probeProcesses({ folder, gits }) {
  for (const [at, git] of gits.entries()) {
    const { root, env, hook } = makeRepository({
      folder,
      git,
      name: `tree-${at}`,
    });
    hook('pre-commit', ': > hook-waits\nsleep 120');
    const before = listProcesses();
    const child = spawn(git, ['commit', '-q', '--allow-empty', '-m', 'Two'], {
      ...{ cwd: root, env, stdio: 'ignore' },
      ...{ detached: !IS_WINDOWS, windowsHide: true },
    });
    await waitForFile(path.join(root, 'hook-waits'));
    const now = listProcesses();
    const tree = treeOf(child.pid, now);
    const outside = startedSince(before, now).filter(
      ({ pid }) => !tree.some((one) => one.pid === pid),
    );
    console.log(git);
    for (const { depth, pid, name } of tree) {
      console.log(`${'  '.repeat(depth + 1)}${pid} ${name}`);
    }
    for (const { pid, parent, name } of outside) {
      console.log(
        `  outside of the tree: ${pid} ${name}, started by ${parent}`,
      );
    }
    endByForce(child.pid, true);
    [...tree, ...outside].forEach(({ pid }) => endByForce(pid));
  }
  for (let time = 1; time <= 3; time++) {
    const started = performance.now();
    const { length } = listProcesses();
    console.log(
      `list ${time}: ${length} processes in ${Math.round(performance.now() - started)} ms`,
    );
  }
  if (IS_WINDOWS) {
    // PowerShell 7 names its modules there, and what it starts hands that on to Windows PowerShell.
    for (const [title, value] of [
      ['a folder that is not there', path.join(folder, 'no-modules')],
      [
        'the modules of PowerShell 7',
        'C:\\Program Files\\PowerShell\\7\\Modules',
      ],
      ['nothing', undefined],
    ]) {
      let answer;
      try {
        answer = `${listProcesses({ PSModulePath: value }).length} processes`;
      } catch (error) {
        answer = error.message.slice(0, 300);
      }
      console.log(`list with ${title} in PSModulePath: ${answer}`);
    }
  }
}
