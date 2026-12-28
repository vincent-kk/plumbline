import { spawn } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';

/** What a window may do with a file that this or another program has open. */
const ACTS = {
  rename: (file) => fs.renameSync(file, `${file}.moved`),
  'replace by a rename': (file) => {
    fs.writeFileSync(`${file}.new`, 'new');
    fs.renameSync(`${file}.new`, file);
  },
  delete: (file) => fs.rmSync(file),
  'delete and make again': (file) => {
    fs.rmSync(file);
    fs.writeFileSync(file, 'again');
  },
  'rename the folder': (file) =>
    fs.renameSync(path.dirname(file), `${path.dirname(file)}-moved`),
};

/** Ways to hold it; each gives what lets it go. */
const HOLDERS = {
  'this program reads it': (file) => {
    const held = fs.openSync(file, 'r');
    return () => fs.closeSync(held);
  },
  'this program appends to it': (file) => {
    const held = fs.openSync(file, 'a');
    return () => fs.closeSync(held);
  },
  'it is the output of another program': (file) => {
    const held = fs.openSync(file, 'a');
    const child = spawn(
      process.execPath,
      ['-e', 'setInterval(() => {}, 1000)'],
      {
        ...{ stdio: ['ignore', held, held], windowsHide: true },
      },
    );
    fs.closeSync(held);
    return () => child.kill('SIGKILL');
  },
};

/** Tells for each way to hold a file which acts the system refuses. */
export function probeFiles(folder) {
  let at = 0;
  for (const [holder, hold] of Object.entries(HOLDERS)) {
    for (const [name, act] of Object.entries(ACTS)) {
      const own = path.join(folder, `files-${at++}`);
      fs.mkdirSync(own);
      const file = path.join(own, 'held.txt');
      fs.writeFileSync(file, 'old');
      const letGo = hold(file);
      let answer = 'done';
      try {
        act(file);
      } catch (error) {
        answer = `${error.code} at ${error.syscall}`;
      }
      letGo();
      console.log(`${holder}; ${name}: ${answer}`);
    }
  }
}
