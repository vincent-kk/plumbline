import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const start = promisify(execFile);

/** Runs git beside the window, as a user does in a terminal; the extension host goes on meanwhile. */
export async function git(root: string, ...args: string[]): Promise<void> {
  await start('git', ['-c', 'maintenance.auto=false', ...args], { cwd: root });
}
