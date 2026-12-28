import type { ChildProcess } from 'node:child_process';
import { isMarkedEnded } from './windows/endedByForce';

/** What Windows gives a process that was ended by force, and many programs a failure of their own. */
const FORCED_CODE = 1;

/** How a process ended: by itself with a code, or by a signal. */
export interface Exit {
  readonly exitCode: number | null;
  readonly signal: NodeJS.Signals | null;
}

/**
 * Tells how a process ended. One that `endTree` ended by force on Windows has a code there like one that failed; it is told as
 * ended by `SIGTERM`, as Node does for its own `kill`.
 * @returns Neither a code nor a signal while it runs.
 */
export function exitOf(
  child: Pick<ChildProcess, 'pid' | 'exitCode' | 'signalCode'>,
): Exit {
  return child.exitCode === FORCED_CODE && isMarkedEnded(child)
    ? { exitCode: null, signal: 'SIGTERM' }
    : { exitCode: child.exitCode, signal: child.signalCode };
}
