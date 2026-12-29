import type { Result } from '#core/tools/git';
import type { GithubFailure } from '../../types/pulls';

const CANCELLED = { ok: false, error: { kind: 'cancelled' } } as const;

/**
 * Waits for work that must not be stopped, such as `gh`, only until the caller cancels.
 * @param start - Starts the work; not called when `signal` has aborted already.
 * @returns The work's value, or `cancelled` at once when `signal` aborts; the work goes on.
 * @throws What the work rejects with, unless the wait was cancelled first.
 */
export function untilAborted<T>(
  start: () => Promise<T>,
  signal: AbortSignal,
): Promise<Result<T, GithubFailure>> {
  if (signal.aborted) {
    return Promise.resolve(CANCELLED);
  }
  return new Promise((resolve, reject) => {
    const stop = () => resolve(CANCELLED);
    signal.addEventListener('abort', stop, { once: true });
    start()
      .then((value) => resolve({ ok: true, value }), reject)
      .finally(() => signal.removeEventListener('abort', stop));
  });
}
