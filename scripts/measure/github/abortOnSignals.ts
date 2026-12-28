import * as os from 'node:os';

/**
 * Makes the signals that end a run early abort it instead, so that it can stop what it started
 * and remove its files. The run then ends with the exit code of the signal.
 */
export function abortOnSignals(): AbortSignal {
  const stopped = new AbortController();
  for (const signal of ['SIGINT', 'SIGHUP', 'SIGTERM'] as const) {
    process.on(signal, () => {
      process.exitCode = 128 + os.constants.signals[signal];
      stopped.abort();
    });
  }
  return stopped.signal;
}
