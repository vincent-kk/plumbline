import { GIT_ERROR } from '../../constants/errorKinds';
import type { GitError } from '../../types/gitError';
import type { Result } from '../../types/result';
import { unlessAborted } from './unlessAborted';

/** One read that several wait for. */
export interface SharedRead<T> {
  /**
   * Waits for it.
   * @param signal - Ends this wait alone. The read is over once nobody waits any more.
   */
  wait(signal?: AbortSignal): Promise<Result<T, GitError>>;
}

/**
 * Starts a read that several can wait for.
 * @param start - Gets the signal that ends it.
 * @param onGivenUp - Called in the moment in which nobody waits any more: whoever comes later needs another one.
 */
export function createSharedRead<T>(
  start: (signal: AbortSignal) => Promise<Result<T, GitError>>,
  onGivenUp: () => void,
): SharedRead<T> {
  const abort = new AbortController();
  const read = start(abort.signal);
  let waiting = 0;
  return {
    wait: async (signal) => {
      waiting += 1;
      const found = await unlessAborted(read, signal).finally(
        () => (waiting -= 1),
      );
      if (found !== undefined) {
        return found;
      }
      if (waiting === 0) {
        onGivenUp();
        abort.abort();
      }
      return { ok: false, error: { kind: GIT_ERROR.cancelled } };
    },
  };
}
