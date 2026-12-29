import { spawnSync, type SpawnSyncReturns } from 'node:child_process';
import { platform } from './system';

/**
 * Runs a program with a terminal of its own, as `script` makes one, and waits for its end.
 * @returns How `script` ended, which fails where it is missing, as on Windows, or may make no terminal, as in a sandbox.
 */
export function inTerminal(...command: string[]): SpawnSyncReturns<string> {
  const words =
    platform === 'linux'
      ? ['-qec', command.join(' '), '/dev/null']
      : ['-q', '/dev/null', ...command];
  return spawnSync('script', words, {
    ...{ encoding: 'utf8', timeout: 60_000 },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}
