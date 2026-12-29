import type { GitError, Result } from '@plumbline/core/tools/git';

/**
 * Gives what a read finds.
 * @param start - Starts the read; it may throw.
 * @param onFailure - Told when the read failed or threw.
 * @returns `undefined` after a failure; it never rejects.
 */
export async function valueOf<T>(
  start: () => Promise<Result<T, GitError>>,
  onFailure: () => void,
): Promise<T | undefined> {
  // Turns what is thrown at once into a rejection too.
  const begin = async () => start();
  const answer = await begin().catch(() => undefined);
  if (answer?.ok) {
    return answer.value;
  }
  onFailure();
  return undefined;
}
