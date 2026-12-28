// Vitest calls the default export before all tests (vitest.config.ts, "globalSetup"). The processes of
// the tests start later and get the variable, and so does every git that they or the product start.
import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';

/** Names a folder that has a `git`, such as `/usr/bin`; without it the first one on the search path is used. */
const VARIABLE = 'PLUMBLINE_TEST_GIT';
/** Its file on macOS and Linux, and on Windows. */
const PROGRAMS = ['git', 'git.exe'];

/** Puts the chosen git first for the tests and the code they test, and says which one it is. */
export default function setUpTestGit(): void {
  const folder = process.env[VARIABLE];
  if (folder !== undefined && folder !== '') {
    if (!PROGRAMS.some((name) => fs.existsSync(path.join(folder, name)))) {
      throw new Error(`${VARIABLE}: no git in ${folder}`);
    }
    process.env.PATH = [folder, process.env.PATH].join(path.delimiter);
  }
  const version = execFileSync('git', ['--version'], { encoding: 'utf8' });
  console.log(`Tests with ${version.trim()}${folder ? ` in ${folder}` : ''}`);
}
