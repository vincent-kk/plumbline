// Vitest calls the default export before all tests (vitest.config.ts, "globalSetup"), and what it
// returns after them. The processes of the tests start later and get the variables.
import * as fs from 'node:fs';
import * as os from 'node:os';
import { makeTestFolder } from './makeTestFolder';

/** The variables `os.tmpdir()` reads, on all systems. */
const VARIABLES = ['TMPDIR', 'TEMP', 'TMP'];

/** A process of another user counts as alive: only one that is gone gives `ESRCH`. */
const isAlive = (pid: number): boolean => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return !(
      error instanceof Error &&
      'code' in error &&
      error.code === 'ESRCH'
    );
  }
};

/** Gives the tests one temporary folder, so that a stopped run leaves nothing for good. */
export default function setUpTestFolder(): () => void {
  // The folder can have a short name on Windows and be a link on macOS, and git tells the long and real one.
  const parent = fs.realpathSync.native(os.tmpdir());
  const folder = makeTestFolder(parent, process.pid, isAlive);
  for (const name of VARIABLES) {
    process.env[name] = folder;
  }
  return () =>
    fs.rmSync(folder, { recursive: true, force: true, maxRetries: 5 });
}
