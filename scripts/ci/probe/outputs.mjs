import { spawn } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { makeRepository, waitForFile } from './repository.mjs';

/** The hook speaks by the shell of git and by another program, before and after its output may be cut. */
const hookOf = (program) =>
  [
    ...['echo shell-out', 'echo shell-err >&2', ': > hook-waits'],
    ...['while [ ! -e go-on ]; do sleep 0.1; done', 'echo shell-later >&2'],
    `"${program}" -e 'process.stderr.write("node-later\\n")'`,
  ].join('\n');

/** Ways to open the file that git gets: what may only append, and what may write anywhere. */
const FLAGS = ['a+', 'w+'];

/**
 * Tells what arrives in a file that git and its hook have as their output, and what becomes of it when it is cut
 * short meanwhile through another opening of the same file.
 */
export async function probeOutputs({ folder, git }) {
  for (const flags of FLAGS) {
    for (const isCut of [false, true]) {
      const name = `outputs-${flags[0]}-${isCut}`;
      const { root, env, hook } = makeRepository({ folder, git, name });
      hook('pre-commit', hookOf(process.execPath.replaceAll('\\', '/')));
      const file = path.join(folder, `${name}.txt`);
      const fd = fs.openSync(file, flags);
      const other = fs.openSync(file, 'r+');
      fs.unlinkSync(file);
      const child = spawn(git, ['commit', '--allow-empty', '-m', 'Two'], {
        ...{ cwd: root, env, windowsHide: true, stdio: ['ignore', fd, fd] },
      });
      const ended = new Promise((done) => child.once('exit', done));
      await waitForFile(path.join(root, 'hook-waits'));
      const read = () => {
        const { size } = fs.fstatSync(other);
        const bytes = Buffer.alloc(size);
        fs.readSync(other, bytes, 0, size, 0);
        return JSON.stringify(bytes.toString());
      };
      const before = read();
      if (isCut) {
        fs.ftruncateSync(other);
      }
      fs.writeFileSync(path.join(root, 'go-on'), '');
      const code = await ended;
      await sleep(200);
      console.log(
        `opened by ${flags}${isCut ? ', cut while the hook waits' : ''}: exit ${code}`,
      );
      console.log(`  while the hook waits: ${before}`);
      console.log(`  at the end: ${read()}`);
      [fd, other].forEach((one) => fs.closeSync(one));
    }
  }
}
