import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

/** Writes files that a thread can run, in a folder of their own. */
export function threadFiles() {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'plumbline-thread-'));
  return {
    folder,
    /** @param body - What it does with each `question`; it answers by `tell`. */
    write: (name: string, body: string) => {
      const file = path.join(folder, name);
      fs.writeFileSync(
        file,
        `const { parentPort } = require('node:worker_threads');
        const tell = (answer) => parentPort.postMessage(answer);
        const started = Date.now() + Math.random();
        parentPort.on('message', (question) => { ${body} });`,
      );
      return file;
    },
    dispose: () => fs.rmSync(folder, { recursive: true, force: true }),
  };
}
