import type { ChildProcess } from 'node:child_process';

/** Tells whether a started process itself has not ended. The `git.exe` of the search path waits for the true one, so it tells of both. */
export const isRunning = ({
  pid,
  exitCode,
  signalCode,
}: Pick<ChildProcess, 'pid' | 'exitCode' | 'signalCode'>): boolean =>
  pid !== undefined && exitCode === null && signalCode === null;
