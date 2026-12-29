// The program itself: `bin` of package.json names the bundle that is made of this file. It ends by itself once nothing is left to do
// and never by `process.exit`, which would cut an answer that still goes through a pipe.
import * as os from 'node:os';
import { run } from './lib/run';

/** The version of package.json, which the build puts in. */
declare const PLUMBLINE_VERSION: string;

// Whoever reads may have enough of it, as `head` has. That is no failure of the program.
for (const stream of [process.stdout, process.stderr]) {
  stream.on('error', (error: NodeJS.ErrnoException) => {
    if (error.code !== 'EPIPE') {
      throw error;
    }
  });
}

void run(process.argv.slice(2), {
  environment: process.env,
  home: os.homedir(),
  folder: process.cwd(),
  version: PLUMBLINE_VERSION,
  answer: (text) => void process.stdout.write(`${text}\n`),
  tell: (text) => void process.stderr.write(`${text}\n`),
}).then((code) => {
  process.exitCode = code;
});
