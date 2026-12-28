import { spawn } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { makeRepository, waitForFile } from './repository.mjs';

/** The hook writes before and after its wait, so a git without a reader meets that too. */
const HOOK =
  'echo before\n: > hook-waits\nsleep 4\necho after\necho after >&2\n: > hook-went-on';
const WAIT_MS = 9_000;

/** What starts git and is then ended by force; it stands for the program that holds the extension. */
const STARTER = `
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const { git, cwd, output, detached } = JSON.parse(process.argv[1]);
const open = (name) => {
  if (output === 'pipe') return 'pipe';
  const file = cwd + '/../' + require('node:path').basename(cwd) + name;
  const fd = fs.openSync(file, 'a+');
  if (output === 'file without a name') fs.unlinkSync(file);
  return fd;
};
const child = spawn(git, ['commit', '--allow-empty', '-m', 'Two'], {
  cwd, detached, windowsHide: true, stdio: ['pipe', open('-out'), open('-err')],
});
child.stdin.end();
child.stdout?.resume();
child.stderr?.resume();
setInterval(() => {}, 1000);
`;

/** Tells whether a commit is finished whose starter was ended while its hook ran. */
export async function probeOutliving({ folder, git }) {
  const cases = ['pipe', 'file', 'file without a name'].flatMap((output) =>
    [false, true].map((detached) => ({ output, detached })),
  );
  const answers = await Promise.all(
    cases.map(async ({ output, detached }, at) => {
      const { root, env, run, hook } = makeRepository({
        folder,
        git,
        name: `outlive-${at}`,
      });
      hook('pre-commit', HOOK);
      const request = JSON.stringify({ git, cwd: root, output, detached });
      const starter = spawn(process.execPath, ['-e', STARTER, request], {
        ...{ env, windowsHide: true },
        stdio: ['ignore', 'ignore', 'pipe'],
      });
      let said = '';
      starter.stderr.on('data', (text) => (said += text));
      const title = `output to a ${output}, detached ${detached}`;
      try {
        await waitForFile(path.join(root, 'hook-waits'));
      } catch (error) {
        starter.kill('SIGKILL');
        return `${title}: could not be told: ${error.message} ${said}`;
      }
      starter.kill('SIGKILL');
      await sleep(WAIT_MS);
      const wentOn = fs.existsSync(path.join(root, 'hook-went-on'));
      const isLocked = fs.existsSync(path.join(root, '.git', 'index.lock'));
      return `${title}: hook went on: ${wentOn}, commits: ${run('rev-list', '--count', 'HEAD')} of 2, index.lock: ${isLocked}`;
    }),
  );
  answers.forEach((answer) => console.log(answer));
}
