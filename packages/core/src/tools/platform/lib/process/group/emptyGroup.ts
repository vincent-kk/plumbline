import type { ChildProcess } from 'node:child_process';
import { LOOK_MS } from '#core/tools/platform/constants/treeEnd';
import { signalGroup } from './signalGroup';

/**
 * Asks a process and those it started to end, and waits until none is left. One that does not
 * listen is ended by the system.
 * @param graceMs - How long they have for it, and at most how long the system has.
 */
export async function emptyGroup(
  child: ChildProcess,
  graceMs: number,
): Promise<void> {
  for (const signal of ['SIGTERM', 'SIGKILL'] as const) {
    signalGroup(child, signal);
    const until = Date.now() + graceMs;
    while (Date.now() < until) {
      if (!signalGroup(child, 0)) {
        // The number of the group may be given to another program now.
        return;
      }
      await new Promise((done) => setTimeout(done, LOOK_MS));
    }
  }
}
