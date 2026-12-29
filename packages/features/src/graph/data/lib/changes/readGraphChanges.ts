import type { GitError, GitRunner, Result } from '@plumbline/tools/git';
import type { RepoWorktree } from '@plumbline/tools/repo';
import type { GraphChanges } from '../../types/graphChanges';
import { readOperation } from './readOperation';
import { readStatus } from './readStatus';

/**
 * Reads what is not committed yet, in background calls that leave the index as it is.
 * @returns The counts, or the failure of git.
 */
export async function readGraphChanges(
  runner: GitRunner,
  wt: RepoWorktree,
  signal?: AbortSignal,
): Promise<Result<GraphChanges, GitError>> {
  const [status, pending] = await Promise.all([
    readStatus(runner, wt, signal),
    readOperation(runner, wt, signal),
  ]);
  if (!status.ok) {
    return status;
  }
  const { changed, untracked, conflicted } = status.value;
  return {
    ok: true,
    value: {
      ...{ changed, untracked, conflicted },
      ...pending,
    },
  };
}
