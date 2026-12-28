import { spawnSync } from 'node:child_process';

/** Gives every git of the search path, the first one first. */
export function findGits() {
  const [program, ...args] =
    process.platform === 'win32'
      ? ['where.exe', 'git.exe']
      : ['which', '-a', 'git'];
  const { stdout } = spawnSync(program, args, { encoding: 'utf8' });
  return [...new Set(stdout.split(/\r?\n/).filter((line) => line !== ''))];
}
