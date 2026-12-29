import { spawnSync } from 'node:child_process';

/**
 * Asks git about the repository in which the script runs.
 * @param {...string} args - The words of the call.
 * @returns What git printed, and nothing when it failed.
 */
export function askGit(...args) {
  const { status, stdout } = spawnSync('git', args, { encoding: 'utf8' });
  return status === 0 ? stdout : undefined;
}
