import type { ChildProcess } from 'node:child_process';

/**
 * Sends a signal to a process and to those it started, on macOS and Linux.
 * @param child - A process that was started with `ownGroup`.
 * @param signal - 0 sends none and only asks whether any of them is left.
 * @returns Whether any of them was there.
 */
export function signalGroup(
  { pid }: ChildProcess,
  signal: NodeJS.Signals | 0,
): boolean {
  if (pid === undefined) {
    return false;
  }
  try {
    return process.kill(-pid, signal);
  } catch {
    // Every process of the group has ended.
    return false;
  }
}
