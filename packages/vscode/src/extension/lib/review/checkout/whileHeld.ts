import type { ChangeGate, RepoWorktree } from '@plumbline/core/tools/repo';

/**
 * Keeps the changes of a repository from the views while several operations run in it. Each holds it too, and the views are
 * to read it once for all of them.
 */
export async function whileHeld<T>(
  gate: ChangeGate,
  { commonDir }: RepoWorktree,
  body: () => Promise<T>,
): Promise<T> {
  const release = gate.hold(commonDir);
  try {
    return await body();
  } finally {
    await release(false);
  }
}
