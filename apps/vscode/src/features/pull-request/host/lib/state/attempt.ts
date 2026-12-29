import type { Result } from '@plumbline/core/tools/git';
import type { Unexpected } from '../../types/review';

/**
 * Asks a dependency and makes a failure of what it throws, so that no view waits for good. The
 * text of the error is dropped, because it may hold an address or a path.
 */
export async function attempt<T, E>(
  ask: () => Promise<Result<T, E>>,
): Promise<Result<T, E | Unexpected>> {
  try {
    return await ask();
  } catch {
    return { ok: false, error: { kind: 'unexpected' } };
  }
}
